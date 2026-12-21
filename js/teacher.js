// 차곡! 선생님 화면
import {
  $, $$, esc, ymd, fmtDay, fmtShort, fmtWhen, fmtTime, monthKey, monthLabel, rid, toast, openModal, confirmBox, qrSvg,
  inHours, nextOpen, remainText, hhmmToMin, minToHHMM, hoursOf, tintFor, bgUrl, BG_PRESETS, PERMS, permName,
  SCOPE_ITEMS, fmtSize, fmtDur, resizeImage, toDate
} from './util.js';
import { S, DB, ctx, keep, cleanup, mergeSettings, baseUrl, logout, mockQ, connQ } from './app.js';
import { wallHtml, bindWall, openPostForm, openViewer, recomputeBoard, createPost, emptyHtml, deletePost } from './components.js';

const T = { rooms: [], boards: [], posts: [], media: [], comments: [], parents: [], threads: [], notices: [], sudas: [] };
let view = null; let viewUnsubs = []; let tm = null;
const vkeep = (f) => { viewUnsubs.push(f); return f; };
const myName = () => '선생님';
const boardName = (id) => T.boards.find((b) => b.id === id)?.title || '';
const TABS = [['boards', '수업 보드'], ['suda', '오늘의 수다'], ['timeline', '타임라인'], ['album', '사진첩'], ['notice', '알림장'], ['chat', '쪽지·채팅'], ['settings', '설정']];
// 휴대폰 아래 메뉴줄에 쓰는 짧은 이름과 선 그림
const SHORT = { boards: '보드', suda: '수다', timeline: '타임라인', album: '사진첩', notice: '알림장', chat: '쪽지', settings: '설정' };
const ico = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  boards: ico('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>'),
  suda: ico('<path d="M4 5h16v11H9l-5 4z"/>'),
  timeline: ico('<path d="M7 4v16M7 7h10M7 12h7M7 17h11"/>'),
  album: ico('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>'),
  notice: ico('<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7"/>'),
  chat: ico('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 8l9 6 9-6"/>'),
  settings: ico('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>')
};

export async function startTeacher() {
  document.body.className = 'teacher-body';
  let rooms = await S.list('rooms').catch(() => []);
  if (!rooms.length) {
    const rid = await S.add('rooms', { name: '우리 반', kind: 'class', createdAt: new Date() });
    rooms = [{ id: rid, name: '우리 반', kind: 'class', createdAt: new Date() }];
  }
  rooms.sort((a, b) => a.createdAt - b.createdAt);
  const saved = localStorage.getItem('chagok-teacher-room');
  ctx.room = rooms.find((r) => r.id === saved) || rooms[0]; ctx.roomId = ctx.room.id;
  T.rooms = rooms;
  const isClass = ctx.room.kind !== 'event';
  const tabs = TABS.filter(([k]) => isClass || !['notice', 'chat'].includes(k));
  $('#app').innerHTML = `<header class="topbar"><div class="wrap topin">
      <a href="#/boards" class="brand"><img src="img/logo-wide.png" alt="차곡!"></a>
      <label class="roomsel"><span class="sr">방 고르기</span><select id="roomSel">${rooms.map((r) => `<option value="${esc(r.id)}" ${r.id === ctx.roomId ? 'selected' : ''}>${r.kind === 'event' ? '[발표] ' : ''}${esc(r.name)}</option>`).join('')}<option value="__new">＋ 새 방 만들기…</option></select></label>
      <nav class="tabs" id="tabs">${tabs.map(([k, n]) => `<a href="#/${k}" data-tab="${k}">${ICON[k]}<span class="tab-full">${n}</span><span class="tab-short">${SHORT[k]}</span>${k === 'settings' ? '<span class="dotn" id="pendDot" hidden></span>' : ''}${k === 'chat' ? '<span class="dotn" id="chatDot" hidden></span>' : ''}</a>`).join('')}</nav>
      <a href="#/settings" class="topset" id="topSet" data-top="settings">${ICON.settings}<span>설정</span><span class="dotn" id="pendDot2" hidden></span></a></div></header>
    <main id="view" class="wrap"></main>`;
  $('#roomSel').onchange = (e) => {
    const v = e.target.value;
    if (v === '__new') { e.target.value = ctx.roomId; return newRoomForm(); }
    localStorage.setItem('chagok-teacher-room', v); location.hash = '#/boards'; location.reload();
  };

  const sched = () => { clearTimeout(tm); tm = setTimeout(() => { headerUpdate(); view?.update?.(); }, 40); };
  keep(DB.watchDoc('config/settings', async (s) => {
    if (!s) { await DB.set('config/settings', { ...mergeSettings(null), className: ctx.room.name }); return; }
    ctx.settings = mergeSettings(s); sched();
  }));
  const w = (col, key, opts = {}) => keep(DB.watch(col, opts, (rows) => { T[key] = rows; sched(); }));
  w('boards', 'boards'); w('posts', 'posts'); w('media', 'media'); w('comments', 'comments');
  w('sudas', 'sudas');
  if (isClass) { w('parents', 'parents'); w('threads', 'threads'); w('notices', 'notices'); }
  const iv = setInterval(() => { if (!$('#view')) return; if (location.hash.startsWith('#/chat')) view?.update?.(); headerUpdate(); }, 60000);
  keep(() => clearInterval(iv));

  window.addEventListener('hashchange', route);
  keep(() => window.removeEventListener('hashchange', route));
  route();
}

function headerUpdate() {
  const s = ctx.settings;
  const pend = T.parents.filter((p) => p.status === 'pending').length;
  const pd = $('#pendDot'); if (pd) { pd.hidden = !pend; pd.textContent = pend; }
  const pd2 = $('#pendDot2'); if (pd2) { pd2.hidden = !pend; pd2.textContent = pend; }
  const now = new Date();
  const unread = T.threads.filter((t) => t.lastFrom === 'parent' && t.lastAt && t.lastAt <= now && (!t.lastReadT || t.lastAt > t.lastReadT)).length;
  const cd = $('#chatDot'); if (cd) { cd.hidden = !unread; cd.textContent = unread; }
}

function route() {
  viewUnsubs.forEach((f) => f()); viewUnsubs = [];
  const [name, id] = (location.hash.slice(2) || 'boards').split('/');
  const blocked = ctx.room.kind === 'event' && ['notice', 'chat'].includes(name);
  const fn = (!blocked && VIEWS[name]) || VIEWS.boards;
  const tab = name === 'board' ? 'boards' : name;
  $$('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  const ts = $('#topSet'); if (ts) ts.classList.toggle('on', tab === 'settings');
  const old = $('#view'); if (!old) return; const el = old.cloneNode(false); old.replaceWith(el);
  view = fn(el, id ? decodeURIComponent(id) : '') || null;
  view?.update?.();
  window.scrollTo(0, 0);
}

// 입력 중인 글이 다시 그려도 사라지지 않게
function keepInputs(root, fn) {
  const act = document.activeElement; const saved = {};
  $$('input[id],textarea[id]', root).forEach((i) => { if (i.value) saved[i.id] = i.value; });
  const focusId = act && root.contains(act) ? act.id : null;
  fn();
  for (const id in saved) { const i = root.querySelector('#' + CSS.escape(id)); if (i && !i.value) i.value = saved[id]; }
  if (focusId) { const i = root.querySelector('#' + CSS.escape(focusId)); if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) { /**/ } } }
}

const chip = (on, label, attrs = '') => `<button type="button" class="chip ${on ? 'on' : ''}" ${attrs}>${label}</button>`;
const permChip = (k) => `<span class="chip sm perm-${k}">학생 ${esc(permName(k))}</span>`;
const pubChip = (on) => `<span class="chip sm ${on ? 'pub-on' : 'gray'}">학부모 ${on ? '공개' : '비공개'}</span>`;

const VIEWS = {
  // ---------------- 수업 보드 목록 ----------------
  boards(el) {
    let filter = '전체';
    el.innerHTML = `<div class="pagehead"><div><h1 class="h">수업 보드</h1><p class="muted">수업마다 날짜별로 기록이 쌓여요.</p></div><div class="stats" id="stats"></div></div>
      <div class="chips" id="subj"></div><div class="bgrid" id="grid"></div>`;
    el.addEventListener('click', (e) => {
      const c = e.target.closest('[data-subj]'); if (c) { filter = c.dataset.subj; this_update(); }
      if (e.target.closest('#newBoard')) newBoardForm();
    });
    const this_update = () => {
      const imgs = T.media.filter((m) => m.type === 'image').length; const vids = T.media.length - imgs;
      $('#stats', el).innerHTML = `<span>보드 <b>${T.boards.length}</b></span><span>기록 <b>${T.posts.length}</b></span><span>사진 <b>${imgs}</b></span><span>영상 <b>${vids}</b></span>`;
      const subs = ['전체', ...new Set(T.boards.map((b) => b.subject).filter(Boolean))];
      $('#subj', el).innerHTML = subs.map((s) => chip(s === filter, esc(s), `data-subj="${esc(s)}"`)).join('');
      const list = T.boards.filter((b) => filter === '전체' || b.subject === filter)
        .sort((a, b) => String(b.lastDate || '').localeCompare(String(a.lastDate || '')) || (b.createdAt - a.createdAt));
      $('#grid', el).innerHTML = `<button class="newcard" id="newBoard"><span class="plus" aria-hidden="true">+</span><span class="h big">새 수업 보드 만들기</span><span class="muted small">수업 이름, 과목, 시작 날짜만 적으면 끝</span></button>` +
        list.map((b) => {
          const ps = T.posts.filter((p) => p.boardId === b.id); const ms = T.media.filter((m) => m.boardId === b.id);
          const thumbs = ms.filter((m) => m.thumb).sort((x, y) => y.createdAt - x.createdAt).slice(0, 3);
          const cov = (i) => thumbs[i] ? `<img src="${esc(thumbs[i].thumb)}" alt="" loading="lazy">` : '';
          return `<a class="card bcard" href="#/board/${encodeURIComponent(b.id)}">
            <div class="bcover" style="background:${tintFor(b.title)}"><div class="c1">${cov(0)}</div><div class="c2">${cov(1)}</div><div class="c3">${cov(2)}${ms.length > 3 ? `<span class="more">+${ms.length - 3}</span>` : ''}</div></div>
            <div class="bbody"><span class="muted small">${esc(b.subject || '')}${b.startDate ? ' · ' + fmtShort(b.startDate) : ''}${b.lastDate && b.lastDate !== b.startDate ? ' ~ ' + fmtShort(b.lastDate) : ''}</span>
            <span class="h btitle">${esc(b.title)}</span><span class="muted small">기록 ${ps.length} · 사진·영상 ${ms.length}</span>
            <span class="row wrap">${permChip(b.studentPerm || 'off')}${pubChip(b.pub)}</span></div></a>`;
        }).join('');
    };
    return { update: this_update };
  },

  // ---------------- 수업 보드 안 ----------------
  board(el, id) {
    el.innerHTML = `<div class="boardhead card flat"><a href="#/boards" class="small">← 수업 보드 목록</a>
      <div class="row between wrap"><div class="stack0"><span class="muted small" id="bMeta"></span><h1 class="h" id="bTitle"></h1><span class="muted" id="bDesc"></span></div>
      <div class="row"><button class="btn" id="bEdit">보드 고치기</button><button class="btn primary" id="bPost">+ 기록 올리기</button></div></div>
      <div class="row wrap toolbar"><span class="lbl">학생 권한</span><div class="seg" id="bPerm">${PERMS.map((p) => `<button data-perm="${p.key}">${p.key === 'off' ? '꺼짐' : p.key === 'view' ? '보기' : p.key === 'comment' ? '댓글' : '올리기'}</button>`).join('')}</div>
      <button class="btn sm" id="bQR">학생 QR 열기</button><button class="btn sm" id="bBg">배경 바꾸기</button><span class="vsep"></span>
      <label class="switch"><input type="checkbox" id="bPub"><span class="sl"></span> 학부모에게 공개</label></div></div>
      <div class="wallbg" id="wallbg"><div class="veil"></div><div class="wallin" id="wall"></div></div>`;
    const board = () => T.boards.find((b) => b.id === id);
    const posts = () => T.posts.filter((p) => p.boardId === id);
    $('#bPost', el).onclick = () => openPostForm({ board: board(), asTeacher: true, myName, settings: ctx.settings, afterTeacherEdit: () => recomputeBoard(board(), ctx.settings) });
    $('#bEdit', el).onclick = () => boardForm(board());
    $('#bQR', el).onclick = () => qrModal('board', board());
    $('#bBg', el).onclick = () => bgModal(board());
    $('#bPerm', el).onclick = async (e) => { const b = e.target.closest('[data-perm]'); if (!b) return; await DB.update('boards/' + id, { studentPerm: b.dataset.perm }); toast(`학생 권한: ${permName(b.dataset.perm)}`); };
    $('#bPub', el).onchange = async (e) => {
      const pub = e.target.checked; await DB.update('boards/' + id, { pub });
      await recomputeBoard({ ...board(), pub }, ctx.settings); toast(pub ? '학부모에게 공개했어요' : '학부모에게 숨겼어요');
    };
    bindWall($('#wall', el), posts, { isTeacher: true, uid: ctx.user.uid, myName, allowDownload: true,
      onAdd: (date) => openPostForm({ board: board(), date, asTeacher: true, myName, settings: ctx.settings, afterTeacherEdit: () => recomputeBoard(board(), ctx.settings) }),
      onEdit: (p) => openPostForm({ board: board(), post: p, asTeacher: true, myName, settings: ctx.settings, afterTeacherEdit: () => recomputeBoard(board(), ctx.settings) }) });
    let sig = '';
    return {
      update() {
        const b = board(); if (!b) { el.innerHTML = '<p class="muted pad">보드를 찾을 수 없어요. 지워졌을 수 있어요.</p>'; return; }
        $('#bMeta', el).textContent = `${b.subject || ''}${b.startDate ? ' · ' + fmtShort(b.startDate) : ''} · 기록 ${posts().length}`;
        $('#bTitle', el).textContent = b.title; $('#bDesc', el).textContent = b.desc || '';
        $$('#bPerm button', el).forEach((x) => x.classList.toggle('on', x.dataset.perm === (b.studentPerm || 'off')));
        $('#bPub', el).checked = !!b.pub;
        const u = bgUrl(b); const wb = $('#wallbg', el);
        wb.style.backgroundImage = u ? `url("${u}")` : 'none';
        const ps = posts(); const cms = T.comments.filter((c) => c.boardId === id);
        const nsig = JSON.stringify([ps.map((p) => [p.id, p.text, p.link, p.hidden, p.tags, p.date, (p.media || []).length]), cms.map((c) => c.id)]);
        if (nsig === sig) return; sig = nsig;
        keepInputs($('#wall', el), () => {
          $('#wall', el).innerHTML = ps.length ? wallHtml(ps, { isTeacher: true, uid: ctx.user.uid, comments: cms, canComment: true, allowDownload: true, addCard: 'all' })
            : emptyHtml('img/empty-board.png', '아직 기록이 없어요', '오늘 수업 사진이나 영상을 올리면\n날짜별로 차곡차곡 쌓여요.', '<button class="btn primary" onclick="document.getElementById(\'bPost\').click()">첫 기록 올리기</button>');
        });
      }
    };
  },

  // ---------------- 오늘의 수다 ----------------
  suda(el, id) {
    let answers = []; let likes = []; let curId = '';
    el.innerHTML = `<div class="pagehead"><div><h1 class="h sd-title"><span class="sd-su">수</span>업<span class="sd-da">다</span>이어리</h1><p class="muted">수업 뒤 아이들이 한 줄씩 생각을 남겨요.</p></div></div>
      <div class="split"><div class="main" id="sMain"></div>
      <aside class="side stack"><form class="card stack" id="sNew"><h2 class="h">새 수다 질문 열기</h2>
        <label class="fld"><span>질문</span><textarea id="sQ" name="q" rows="2" maxlength="200" required placeholder="오늘 수업에서 가장 기억에 남는 순간은?"></textarea></label>
        <div class="chips" id="sBank">${['오늘 수업을 한 단어로 말하면?', '내 몸이 가장 잘 움직인 순간은?', '다음 시간에 꼭 해 보고 싶은 것은?', '오늘 고마웠던 친구와 그 까닭은?', '오늘 새로 알게 된 것 한 가지는?'].map((q) => `<button type="button" class="chip sm" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
        <label class="fld"><span>연결할 수업 보드 (선택)</span><select name="board" id="sBoard"></select></label>
        <button class="btn primary">질문 열기</button></form>
        <h3 class="h sm">지난 수다</h3><div class="stack" id="sPast"></div></aside></div>`;
    $('#sBank', el).onclick = (e) => { const c = e.target.closest('[data-q]'); if (c) $('#sQ', el).value = c.dataset.q; };
    $('#sNew', el).onsubmit = async (e) => {
      e.preventDefault(); const f = e.target; const q = f.q.value.trim(); if (!q) return;
      const sid = await DB.add('sudas', { question: q, date: ymd(), boardId: f.board.value || '', open: true, showNames: true, createdAt: new Date() });
      f.q.value = ''; location.hash = '#/suda/' + sid; toast('새 수다를 열었어요. 학생 QR을 열어 주세요.');
    };
    const watchSuda = (sid) => {
      viewUnsubs.forEach((f) => f()); viewUnsubs = [];
      if (!sid) return;
      vkeep(DB.watch(`sudas/${sid}/answers`, {}, (r) => { answers = r; render(); }));
      vkeep(DB.watch(`sudas/${sid}/likes`, {}, (r) => { likes = r; render(); }));
    };
    const render = () => {
      const list = [...T.sudas].sort((a, b) => b.createdAt - a.createdAt);
      const sid = id || list[0]?.id || '';
      if (sid !== curId) { curId = sid; answers = []; likes = []; watchSuda(sid); }
      const s = T.sudas.find((x) => x.id === sid);
      const bsel = $('#sBoard', el); const bv = bsel.value;
      bsel.innerHTML = '<option value="">연결 안 함</option>' + T.boards.map((b) => `<option value="${esc(b.id)}">${esc(b.title)}</option>`).join(''); bsel.value = bv;
      $('#sPast', el).innerHTML = list.map((x) => `<a class="card pastq ${x.id === sid ? 'sel' : ''}" href="#/suda/${encodeURIComponent(x.id)}"><span class="muted small">${fmtShort(x.date)}${x.open ? ' · 열림' : ''}</span><span class="b">${esc(x.question)}</span></a>`).join('') || '<p class="muted small">아직 없어요</p>';
      const main = $('#sMain', el);
      if (!s) { main.innerHTML = emptyHtml('img/empty-board.png', '아직 열린 수다가 없어요', '새 수다 질문을 열면\n학생들이 QR로 들어와 생각을 남겨요.'); return; }
      const roster = ctx.settings.roster || [];
      const answeredNos = new Set(answers.map((a) => a.no));
      const missing = roster.filter((r) => !answeredNos.has(r.no)).map((r) => r.no);
      const likeCount = (aid) => likes.filter((l) => l.aid === aid).length;
      const sorted = [...answers].sort((a, b) => b.at - a.at);
      const colors = ['#FFFFFF', '#FDF0D2', '#DCEEDF', '#E3ECF6'];
      keepInputs(main, () => {
        main.innerHTML = `<section class="sudaq"><div class="row between wrap"><span class="row"><img src="img/suda-logo.png" alt="오늘의 수다" class="sudalogo"><span class="small">${fmtDay(s.date)}${s.boardId ? ' · ' + esc(boardName(s.boardId)) : ''}</span></span>
          <span class="small">답한 친구 <b class="big-y">${answers.length}</b>${roster.length ? ' / ' + roster.length : ''}</span></div>
          <h1 class="h">${esc(s.question)}</h1>
          <div class="row wrap"><button class="btn sm" id="sQR">학생 QR 열기</button>
          ${chip(s.showNames, '이름 보이기', 'data-names="1"')}${chip(!s.showNames, '이름 숨기기', 'data-names="0"')}
          <button class="btn sm" id="sOpen">${s.open ? '수다 닫기' : '다시 열기'}</button><span class="grow"></span>
          <button class="btn sm yellow" id="sAttach">수업 보드에 붙이기</button><button class="btn sm ghost-d" id="sDel">지우기</button></div></section>
          ${missing.length ? `<p class="muted small">아직 안 쓴 친구: ${missing.join(' · ')}</p>` : ''}
          <div class="talks">${sorted.map((a, i) => `<div class="talk"><div class="bubble" style="background:${colors[i % 4]}">${esc(a.text)}</div><div class="row between small"><b>${esc(a.no)}번 ${esc(a.name || '')}</b><span class="row">공감 ${likeCount(a.id)}<button class="link-btn danger xs" data-delans="${esc(a.id)}">지우기</button></span></div></div>`).join('') || '<p class="muted">아직 올라온 수다가 없어요.</p>'}</div>`;
      });
      $('#sQR', main).onclick = () => qrModal('suda', s);
      $$('[data-names]', main).forEach((b) => b.onclick = () => DB.update('sudas/' + s.id, { showNames: b.dataset.names === '1' }));
      $('#sOpen', main).onclick = () => DB.update('sudas/' + s.id, { open: !s.open });
      $('#sDel', main).onclick = async () => { if (await confirmBox('이 수다와 학생들의 답을 모두 지울까요?', '지우기')) { await DB.batch([...answers.map((a) => ({ type: 'del', path: `sudas/${s.id}/answers/${a.id}` })), ...likes.map((l) => ({ type: 'del', path: `sudas/${s.id}/likes/${l.id}` })), { type: 'del', path: 'sudas/' + s.id }, { type: 'del', path: 'keys/' + s.id }]); location.hash = '#/suda'; } };
      $$('[data-delans]', main).forEach((b) => b.onclick = async () => { if (await confirmBox('이 답을 지울까요?', '지우기')) DB.del(`sudas/${s.id}/answers/${b.dataset.delans}`); });
      $('#sAttach', main).onclick = () => attachSuda(s, sorted);
    };
    return { update: render };
  },

  // ---------------- 타임라인 ----------------
  timeline(el) {
    let month = '';
    el.innerHTML = `<div class="pagehead"><div><h1 class="h">타임라인</h1><p class="muted">한 해의 수업을 날짜순으로 봐요.</p></div><div class="chips" id="tlM"></div></div><div class="tl" id="tl"></div>`;
    el.addEventListener('click', (e) => { const c = e.target.closest('[data-m]'); if (c) { month = c.dataset.m; up(); } });
    const up = () => {
      const months = [...new Set(T.posts.map((p) => monthKey(p.date)))].sort().reverse();
      if (month && !months.includes(month)) month = '';
      $('#tlM', el).innerHTML = chip(!month, '전체', 'data-m=""') + months.map((m) => chip(m === month, monthLabel(m).replace(/^\d+년 /, ''), `data-m="${m}"`)).join('');
      const groups = {};
      T.posts.filter((p) => !month || monthKey(p.date) === month).forEach((p) => { const k = p.date + '|' + p.boardId; (groups[k] = groups[k] || []).push(p); });
      const keys = Object.keys(groups).sort().reverse();
      $('#tl', el).classList.toggle('empty', !keys.length);
      $('#tl', el).innerHTML = keys.length ? keys.map((k) => {
        const [d, bid] = k.split('|'); const ps = groups[k]; const b = T.boards.find((x) => x.id === bid);
        const ms = ps.flatMap((p) => p.media || []);
        const ims = ms.filter((m) => m.type === 'image').length;
        return `<div class="tlrow"><div class="tldate"><b class="h">${fmtShort(d)}</b><span class="muted small">${fmtDay(d).split(' ').pop()}</span></div>
          <a class="card tlcard" href="#/board/${encodeURIComponent(bid)}"><div class="row wrap"><span class="chip sm">${esc(b?.subject || '수업')}</span><span class="h">${esc(b?.title || '지워진 보드')}</span></div>
          <div class="thumbs">${ms.filter((m) => m.thumb).slice(0, 5).map((m) => `<img src="${esc(m.thumb)}" alt="" loading="lazy">`).join('')}${ms.length > 5 ? `<span class="more">+${ms.length - 5}</span>` : ''}</div>
          <span class="muted small">사진 ${ims} · 영상 ${ms.length - ims} · 글 ${ps.filter((p) => p.text).length}</span></a></div>`;
      }).join('') : emptyHtml('img/empty-album.png', '아직 쌓인 기록이 없어요', '수업 보드에 기록을 올리면\n이곳에 날짜순으로 모여요.');
    };
    return { update: up };
  },

  // ---------------- 사진첩 ----------------
  album(el) { return albumView(el, () => T.media, { boardsList: () => T.boards, download: true }); },

  // ---------------- 알림장 ----------------
  notice(el, id) {
    let acks = []; let ackFor = '';
    el.innerHTML = `<div class="split"><aside class="side stack"><div class="row between"><h1 class="h">알림장</h1><a class="btn sm primary" href="#/notice">새 알림장</a></div><div class="stack" id="nList"></div></aside>
      <div class="main"><div class="card stack" id="nRead" hidden></div><form class="card stack" id="nForm">
        <h2 class="h" id="nTitle">새 알림장</h2>
        <label class="fld"><span>날짜</span><input type="date" name="date" id="nDate" required></label>
        <label class="fld"><span>한 줄에 하나씩 적어요</span><textarea name="items" id="nItems" rows="7" placeholder="내일 체육복 입고 오기&#10;겨울방학 계획서 금요일까지 내기"></textarea></label>
        <label class="check"><input type="checkbox" name="ack" id="nAck" checked> 학부모 "확인했어요" 받기</label>
        <div class="row wrap"><span class="lbl">올리는 때</span><div class="chips" id="nWhen">${chip(true, '지금', 'data-w="now"')}${chip(false, '오늘 15:00', 'data-w="t15"')}${chip(false, '내일 08:30', 'data-w="tm"')}${chip(false, '직접 고르기', 'data-w="custom"')}</div>
        <input type="datetime-local" id="nAt" hidden></div>
        <div class="row end"><button type="button" class="btn" id="nCancel" hidden>취소</button><button class="btn primary" id="nGo">올리기</button></div></form>
        <div id="nAcks"></div></div></div>`;
    let when = 'now';
    const form = $('#nForm', el);
    $('#nWhen', el).onclick = (e) => { const c = e.target.closest('[data-w]'); if (!c) return; when = c.dataset.w; $$('#nWhen .chip', el).forEach((x) => x.classList.toggle('on', x === c)); $('#nAt', el).hidden = when !== 'custom'; };
    const pubAt = () => {
      const d = new Date();
      if (when === 't15') { d.setHours(15, 0, 0, 0); return d; }
      if (when === 'tm') { d.setDate(d.getDate() + 1); d.setHours(8, 30, 0, 0); return d; }
      if (when === 'custom') { const v = $('#nAt', el).value; return v ? new Date(v) : new Date(); }
      return d;
    };
    let loaded = '';
    let editing = false;
    const cur = () => T.notices.find((n) => n.id === id);
    // 이미 올린 알림장은 읽기 화면으로 보여 주고, "고치기"를 눌렀을 때만 날짜와 내용을 고칠 수 있게 합니다.
    const fillForm = (n) => {
      $('#nTitle', el).textContent = n ? `${fmtDay(n.date)} 알림장 고치기` : '새 알림장';
      form.date.value = n ? n.date : ymd(new Date(Date.now() + (new Date().getHours() >= 12 ? 86400000 : 0)));
      form.items.value = n ? (n.items || []).join('\n') : '';
      form.ack.checked = n ? !!n.needAck : true;
      $('#nGo', el).textContent = n ? '저장' : '올리기';
      $('#nCancel', el).hidden = !n;
      when = n ? 'keep' : 'now';
      $$('#nWhen .chip', el).forEach((x) => x.classList.toggle('on', !n && x.dataset.w === 'now'));
      $('#nAt', el).hidden = true;
    };
    const showMode = () => {
      const n = cur(); const reading = !!n && !editing;
      $('#nRead', el).hidden = !reading; form.hidden = reading;
      if (!reading) return;
      const now = new Date();
      const st = n.publishAt > now ? `${fmtWhen(n.publishAt)}에 올라가요` : `${fmtWhen(n.publishAt)} 올림`;
      $('#nRead', el).innerHTML = `<div class="row between wrap"><h2 class="h">${esc(fmtDay(n.date))} 알림장</h2><span class="muted small">${esc(st)}${n.needAck ? ' · 확인 받기' : ''}</span></div>
        <ol class="nread">${(n.items || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
        <div class="row end"><button type="button" class="btn ghost-d" id="nDel">지우기</button><button type="button" class="btn primary" id="nEdit">고치기</button></div>`;
      $('#nEdit', el).onclick = () => { editing = true; fillForm(cur()); showMode(); form.items.focus(); };
      $('#nDel', el).onclick = async () => { const c = cur(); if (c && await confirmBox('이 알림장을 지울까요?', '지우기')) { await DB.del('notices/' + c.id); location.hash = '#/notice'; } };
    };
    $('#nCancel', el).onclick = () => { editing = false; showMode(); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const items = form.items.value.split('\n').map((x) => x.trim()).filter(Boolean);
      if (!items.length) { toast('알림장 내용을 적어 주세요'); return; }
      const data = { date: form.date.value, items, needAck: form.ack.checked, updatedAt: new Date() };
      const n = cur();
      if (!n || when !== 'keep') data.publishAt = n && when === 'now' && n.publishAt <= new Date() ? n.publishAt : pubAt();
      if (n) { await DB.update('notices/' + n.id, data); toast('고쳤어요'); editing = false; showMode(); } else {
        const nid = await DB.add('notices', { ...data, createdAt: new Date() });
        toast(data.publishAt > new Date() ? `${fmtWhen(data.publishAt)}에 올라가요` : '올렸어요'); location.hash = '#/notice/' + nid;
      }
    };
    const up = () => {
      const list = [...T.notices].sort((a, b) => (b.publishAt - a.publishAt));
      const appr = T.parents.filter((p) => p.status === 'approved');
      const now = new Date();
      $('#nList', el).innerHTML = list.map((n) => {
        const st = n.publishAt > now ? `${fmtWhen(n.publishAt)} 예약` : n.needAck ? `확인 ${n.ackCount || 0}` : '올림';
        return `<a class="card nitem ${n.id === id ? 'sel' : ''}" href="#/notice/${encodeURIComponent(n.id)}"><span class="row between"><b>${fmtDay(n.date)}</b><span class="small muted">${esc(st)}</span></span><span class="muted small ell">${esc((n.items || [])[0] || '')}</span></a>`;
      }).join('') || '<p class="muted small">아직 알림장이 없어요</p>';
      const n = cur();
      if (loaded !== (id || 'new')) {
        loaded = id || 'new';
        editing = false; fillForm(n);
        if (n && ackFor !== n.id) { ackFor = n.id; viewUnsubs.forEach((f) => f()); viewUnsubs = []; vkeep(DB.watch('acks', { where: [['nid', '==', n.id]] }, (r) => { acks = r; up(); })); }
      }
      if (!editing) showMode();
      const ab = $('#nAcks', el);
      if (n && n.needAck) {
        const ackedNos = new Set(acks.map((a) => a.childNo));
        const roster = ctx.settings.roster?.length ? ctx.settings.roster : [...new Set(appr.map((p) => p.childNo))].sort((a, b) => a - b).map((no) => ({ no }));
        if (n.ackCount !== acks.length) DB.update('notices/' + n.id, { ackCount: acks.length }).catch(() => {});
        ab.innerHTML = `<div class="card stack"><div class="row between"><b>확인한 가정</b><span class="muted small">${ackedNos.size} / ${roster.length}</span></div>
          <div class="nums">${roster.map((r) => `<span class="num ${ackedNos.has(r.no) ? 'ok' : ''}" title="${esc(r.name || '')}">${r.no}</span>`).join('')}</div>
          <span class="muted small">초록 번호는 학부모가 "확인했어요"를 누른 가정이에요.</span></div>`;
      } else ab.innerHTML = '';
    };
    return { update: up };
  },

  // ---------------- 쪽지·채팅 ----------------
  chat(el, puid) {
    let tab = 'chat'; let msgs = []; let watching = '';
    el.innerHTML = `<div class="pagehead"><div><h1 class="h">쪽지·채팅</h1><p class="muted">소통 시간 밖에는 예약으로 보내져요.</p></div></div><div class="hoursbar" id="hb"></div><div class="split chat"><aside class="side card flat" id="cList"></aside><section class="main card flat convo" id="cMain"></section></div>`;
    const appr = () => T.parents.filter((p) => p.status === 'approved').sort((a, b) => a.childNo - b.childNo);
    const thread = (id) => T.threads.find((t) => t.id === id);
    const up = () => {
      const st = ctx.settings; const open = inHours(new Date(), st); const h = hoursOf(st);
      $('#hb', el).className = 'hoursbar ' + (open ? 'open' : 'closed');
      $('#hb', el).innerHTML = open ? `<b>지금은 소통 시간이에요</b> · ${minToHHMM(h.start)} ~ ${minToHHMM(h.end)} (${remainText(st)})<span>시간 밖에는 학부모님도 선생님도 예약 발송만 할 수 있어요</span>`
        : `<b>지금은 소통 시간이 아니에요</b> · ${minToHHMM(h.start)} ~ ${minToHHMM(h.end)}<span>보내는 글은 ${fmtWhen(nextOpen(new Date(), st))}에 전해져요</span>`;
      const now = new Date();
      $('#cList', el).innerHTML = `<div class="pad"><button class="btn w100" id="multiNote">여러 가정에 쪽지 쓰기</button></div>` + (appr().map((p) => {
        const t = thread(p.id) || {}; const unread = t.lastFrom === 'parent' && t.lastAt && t.lastAt <= now && (!t.lastReadT || t.lastAt > t.lastReadT);
        return `<a class="room ${p.id === puid ? 'sel' : ''}" href="#/chat/${encodeURIComponent(p.id)}"><span class="av">${esc(p.childNo)}</span>
          <span class="grow ell"><b>${esc(p.childName)} ${esc(p.relation || '')}</b><br><span class="muted small">${esc(t.lastText || '아직 대화가 없어요')}</span></span>
          <span class="small muted">${t.lastAt ? fmtWhen(t.lastAt) : ''}${unread ? '<span class="dotn">새</span>' : ''}</span></a>`;
      }).join('') || '<p class="muted pad">승인된 학부모가 아직 없어요. 설정에서 가입 신청을 승인해 주세요.</p>');
      $('#multiNote', el).onclick = () => multiNote(appr());
      const p = appr().find((x) => x.id === puid);
      const main = $('#cMain', el);
      if (!p) { main.innerHTML = '<p class="muted pad">학부모를 골라 주세요.</p>'; return; }
      if (watching !== puid) {
        watching = puid; viewUnsubs.forEach((f) => f()); viewUnsubs = [];
        vkeep(DB.watch(`threads/${puid}/msgs`, {}, (r) => { msgs = r; up(); }));
        DB.set('threads/' + puid, { lastReadT: new Date() }, true).catch(() => {});
      }
      const t = thread(puid);
      if (t && t.lastFrom === 'parent' && t.lastAt <= now && (!t.lastReadT || t.lastAt > t.lastReadT)) DB.set('threads/' + puid, { lastReadT: new Date() }, true).catch(() => {});
      const shown = msgs.filter((m) => m.kind === tab && (m.from === 'teacher' || m.deliverAt <= now)).sort((a, b) => a.deliverAt - b.deliverAt);
      const vac = !!st.vacation;
      keepInputs(main, () => {
        main.innerHTML = `<div class="row between convohead"><div><b class="h">${esc(p.childNo)}번 ${esc(p.childName)} ${esc(p.relation || '')}</b><br><span class="muted small">${esc(p.email || '')}</span></div>
          <div class="seg">${['chat', 'note'].map((k) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${k === 'chat' ? '채팅' : '쪽지'}</button>`).join('')}</div></div>
          <div class="msgs" id="msgs">${shown.map((m) => msgHtml(m, 'teacher')).join('') || '<p class="muted center">아직 주고받은 글이 없어요</p>'}</div>
          ${tab === 'chat' && vac ? '<p class="muted pad">방학 중에는 채팅을 닫아 두었어요. 쪽지로 보내 주세요.</p>' : composeHtml(tab, open, st)}`;
      });
      const box = $('#msgs', main); box.scrollTop = box.scrollHeight;
      $$('[data-tab]', main).forEach((b) => b.onclick = () => { tab = b.dataset.tab; up(); });
      $$('[data-cancel]', main).forEach((b) => b.onclick = async () => { if (await confirmBox('예약한 글을 취소할까요?', '취소하기')) DB.del(`threads/${puid}/msgs/${b.dataset.cancel}`); });
      bindCompose(main, tab, st, async (payload) => {
        await DB.add(`threads/${puid}/msgs`, { ...payload, from: 'teacher', authorUid: ctx.user.uid, createdAt: new Date() });
        await DB.set('threads/' + puid, { parentUid: puid, childNo: p.childNo, label: `${p.childName} ${p.relation || ''}`, lastText: payload.title || payload.text, lastAt: payload.deliverAt, lastFrom: 'teacher' }, true);
      });
    };
    return { update: up };
  },

  // ---------------- 설정 ----------------
  settings(el) {
    const isClass = ctx.room.kind !== 'event';
    el.innerHTML = `<div class="pagehead"><h1 class="h">설정</h1><span class="muted">${isClass ? '우리 반 방' : '발표·연수용 방'} · ${esc(ctx.room.name)}</span></div><div class="split rev"><div class="main stack">
      ${isClass ? `<section class="card stack" id="secPend"></section>
      <section class="card stack"><h2 class="h">학부모 공개 범위</h2><b>학부모 화면에 보일 것</b><div class="checks" id="scope"></div>
        <b>수업 기록은 어디까지</b><div class="stack" id="range"></div></section>
      <section class="card stack" id="secParents"></section>` : `<section class="card stack"><h2 class="h">발표·연수용 방</h2><p class="muted">이 방에는 학부모·알림장·쪽지가 없고, 수업 보드와 오늘의 수다만 있어요. 참가자는 QR을 찍어 들어와요. 명렬표를 비워 두면 참가자가 번호와 이름을 직접 적고 들어와요.</p></section>`}
      <section class="card stack"><h2 class="h">방 관리</h2>
        <form class="row wrap" id="roomForm"><label class="fld grow"><span>방 이름</span><input id="roomN" name="n" maxlength="40" required></label><button class="btn primary">이름 바꾸기</button></form>
        <div class="row wrap"><button class="btn" id="roomNew">＋ 새 방 만들기</button><button class="btn ghost-d" id="roomDel">이 방 지우기</button></div>
        <span class="muted small">방마다 수업 보드·사진첩·오늘의 수다·학생 QR이 따로 있어요. 위쪽 방 고르기에서 언제든 바꿀 수 있어요.</span></section></div>
      <aside class="side stack">
        ${isClass ? `<section class="card stack center"><h2 class="h">학부모 안내 QR</h2><div id="pQR"></div><span class="muted small">안내장에 붙여 보내세요. 찍으면 구글 로그인으로 이어지고, 가입 신청이 이곳에 올라와요.</span><button class="btn w100" id="copyLink">주소 복사하기</button></section>` : ''}
        <form class="card stack" id="clsForm"><h2 class="h">${isClass ? '반 정보' : '참가자'}</h2>${isClass ? '<label class="fld"><span>반 이름 (학부모 화면 위쪽에 보여요)</span><input id="clsN" name="n" maxlength="30"></label><label class="fld"><span>학년도</span><input id="clsY" name="y" type="number" min="2020" max="2100"></label>' : ''}
          <label class="fld"><span>명렬표 (한 줄에 "번호 이름")</span><textarea id="roster" name="r" rows="8" placeholder="1 강민준&#10;2 김서연"></textarea></label><button class="btn primary">저장</button></form>
        ${isClass ? `<form class="card stack" id="hrForm"><h2 class="h">쪽지·채팅 시간</h2><div class="row"><input type="time" name="s" id="hS"><span>~</span><input type="time" name="e" id="hE"></div>
          <span class="muted small">이 시간 밖에는 학부모님과 선생님 모두 예약 발송만 돼요. 예약한 글은 다음 소통 시간이 시작될 때 전해져요.</span>
          <label class="check"><input type="checkbox" name="wk" id="hW"> 주말에도 예약 발송만</label><label class="check"><input type="checkbox" name="vac" id="hV"> 방학 중 (채팅 닫고 쪽지만)</label><button class="btn primary">저장</button></form>` : ''}
        <section class="card stack"><h2 class="h">저장 공간 (이 방)</h2><div class="meter"><div id="stBar"></div></div><span class="muted small" id="stTxt"></span></section>
        <button class="btn" id="out2">로그아웃</button></aside></div>`;
    const link = baseUrl() + '?r=' + encodeURIComponent(ctx.roomId) + mockQ() + connQ();
    if (isClass) {
      $('#pQR', el).innerHTML = qrSvg(link, 200);
      $('#copyLink', el).onclick = async () => { try { await navigator.clipboard.writeText(link); toast('주소를 복사했어요'); } catch (e) { prompt('주소를 복사해 주세요', link); } };
    }
    $('#out2', el).onclick = logout;
    $('#roomNew', el).onclick = newRoomForm;
    $('#roomForm', el).onsubmit = async (e) => {
      e.preventDefault(); const n = e.target.n.value.trim(); if (!n) return;
      await S.update('rooms/' + ctx.roomId, { name: n }); ctx.room.name = n;
      if (!isClass) await save({ className: n });
      toast('방 이름을 바꿨어요'); setTimeout(() => location.reload(), 600);
    };
    $('#roomDel', el).onclick = () => deleteRoom();
    const save = (patch) => DB.set('config/settings', { ...ctx.settings, ...patch });
    $('#clsForm', el).onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      const roster = f.r.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^(\d+)\s*[.)\-]?\s*(.*)$/); return m ? { no: Number(m[1]), name: m[2].trim() } : null; }).filter(Boolean).sort((a, b) => a.no - b.no);
      const patch = { roster };
      if (isClass) { patch.className = f.n.value.trim() || '우리 반'; patch.year = Number(f.y.value) || new Date().getFullYear(); }
      await save(patch); toast('저장했어요');
    };
    if (isClass) $('#hrForm', el).onsubmit = async (e) => {
      e.preventDefault(); const f = e.target; const st = hhmmToMin(f.s.value), en = hhmmToMin(f.e.value);
      if (!(en > st)) { toast('끝나는 시간이 시작보다 늦어야 해요'); return; }
      await save({ startMin: st, endMin: en, weekendScheduleOnly: f.wk.checked, vacation: f.vac.checked }); toast('저장했어요');
    };
    el.addEventListener('change', async (e) => {
      const sc = e.target.closest('[data-scope]');
      if (sc) { await save({ scope: { ...ctx.settings.scope, [sc.dataset.scope]: sc.checked } }); toast('바꿨어요'); }
      const rg = e.target.closest('[name="rangeMode"]');
      if (rg) {
        await save({ rangeMode: rg.value }); toast('공개 범위를 다시 맞추는 중…');
        const st = { ...ctx.settings, rangeMode: rg.value };
        for (const b of T.boards) await recomputeBoard(b, st);
        toast('공개 범위를 바꿨어요');
      }
    });
    el.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-appr]'); const r = e.target.closest('[data-rej]'); const k = e.target.closest('[data-kick]');
      if (a) { await DB.update('parents/' + a.dataset.appr, { status: 'approved', approvedAt: new Date() }); toast('승인했어요'); }
      if (r && await confirmBox('이 가입 신청을 거절할까요?', '거절')) await DB.update('parents/' + r.dataset.rej, { status: 'rejected' });
      if (k && await confirmBox('이 학부모를 내보낼까요? 다시 들어오려면 가입 신청부터 해야 해요.', '내보내기')) await DB.del('parents/' + k.dataset.kick);
    });
    let first = true;
    const up = () => {
      const s = ctx.settings;
      if (first) {
        first = false;
        $('#roomN', el).value = ctx.room.name;
        $('#roster', el).value = (s.roster || []).map((r) => `${r.no} ${r.name}`).join('\n');
        if (isClass) {
          $('#clsN', el).value = s.className; $('#clsY', el).value = s.year;
          $('#hS', el).value = minToHHMM(s.startMin); $('#hE', el).value = minToHHMM(s.endMin); $('#hW', el).checked = s.weekendScheduleOnly; $('#hV', el).checked = !!s.vacation;
        }
      }
      const total = T.media.reduce((a, m) => a + (m.size || 0), 0); const cap = 5e9;
      $('#stBar', el).style.width = Math.min(100, (total / cap) * 100) + '%';
      $('#stTxt', el).textContent = `${fmtSize(total)} 사용 · 무료 5GB 기준(모든 방 합계) · 사진 ${T.media.filter((m) => m.type === 'image').length}장, 영상 ${T.media.filter((m) => m.type === 'video').length}개`;
      if (!isClass) return;
      $('#scope', el).innerHTML = SCOPE_ITEMS.map((it) => `<label class="check box"><input type="checkbox" data-scope="${it.key}" ${s.scope[it.key] ? 'checked' : ''}> ${esc(it.name)}</label>`).join('');
      $('#range', el).innerHTML = [['perBoard', '보드마다 정하기', '새 보드는 숨김으로 시작하고, 보드에서 "학부모에게 공개"를 켠 것만 보여요. 기록 하나씩 숨길 수도 있어요.'], ['mine', '우리 아이가 나온 기록만', '공개한 보드 안에서도, 기록에 이름표를 붙인 학생의 학부모에게만 보여요.']]
        .map(([k, n, d]) => `<label class="radio ${s.rangeMode === k ? 'on' : ''}"><input type="radio" name="rangeMode" value="${k}" ${s.rangeMode === k ? 'checked' : ''}><span><b>${n}</b><br><span class="muted small">${d}</span></span></label>`).join('');
      const pend = T.parents.filter((p) => p.status === 'pending');
      $('#secPend', el).innerHTML = `<div class="row between"><h2 class="h">학부모 가입 신청 ${pend.length ? `<span class="red">${pend.length}</span>` : ''}</h2><span class="muted small">승인 전에는 아무것도 볼 수 없어요</span></div>` +
        (pend.map((p) => `<div class="pendrow"><span class="grow"><b>${esc(p.childNo)}번 ${esc(p.childName)} ${esc(p.relation)}</b>${rosterCheck(p)}<br><span class="muted small">${esc(p.email)} · ${fmtWhen(p.createdAt)}</span></span><button class="btn sm" data-rej="${esc(p.id)}">거절</button><button class="btn sm primary" data-appr="${esc(p.id)}">승인</button></div>`).join('') || '<p class="muted small">새 신청이 없어요</p>');
      const ok = T.parents.filter((p) => p.status === 'approved').sort((a, b) => a.childNo - b.childNo);
      const rej = T.parents.filter((p) => p.status === 'rejected');
      $('#secParents', el).innerHTML = `<div><h2 class="h">가입한 학부모</h2><span class="muted small">내보내면 다시 신청해야 볼 수 있어요</span></div>
        <div class="bigcount"><b>${ok.length}</b><span>가정</span></div>
        <div class="plist">${ok.map((p) => `<div class="prow"><span><b>${esc(p.childNo)}번 ${esc(p.childName)}</b> ${esc(p.relation)}<br><span class="muted small">${esc(p.email)}</span></span><button class="link-btn danger" data-kick="${esc(p.id)}">내보내기</button></div>`).join('') || '<p class="muted small">아직 없어요</p>'}</div>
        ${rej.length ? `<details><summary class="muted small">거절한 신청 ${rej.length}</summary>${rej.map((p) => `<div class="prow"><span>${esc(p.childNo)}번 ${esc(p.childName)} ${esc(p.relation)} · ${esc(p.email)}</span><span><button class="link-btn" data-appr="${esc(p.id)}">승인</button> <button class="link-btn danger" data-kick="${esc(p.id)}">지우기</button></span></div>`).join('')}</details>` : ''}`;
    };
    return { update: up };
  }
};

function rosterCheck(p) {
  const r = (ctx.settings.roster || []).find((x) => x.no === p.childNo);
  if (!r) return ctx.settings.roster?.length ? ' <span class="chip sm warn">명렬표에 없는 번호</span>' : '';
  return r.name === p.childName ? ' <span class="chip sm pub-on">명렬표와 같아요</span>' : ` <span class="chip sm warn">명렬표 이름: ${esc(r.name)}</span>`;
}

// ---------- 사진첩 (학부모 화면도 같이 씀) ----------
export function albumView(el, getMedia, { boardsList, download, showVideo = true }) {
  let bf = ''; let tf = 'all';
  el.innerHTML = `<div class="pagehead"><div><h1 class="h">사진첩</h1><p class="muted">모든 수업의 사진·영상을 모아 봐요.</p></div></div>
    <div class="chips" id="aB"></div><div class="chips" id="aT"></div><div id="aG"></div>`;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-bf]'); if (b) { bf = b.dataset.bf; up(); return; }
    const t = e.target.closest('[data-tf]'); if (t) { tf = t.dataset.tf; up(); return; }
    const m = e.target.closest('[data-mi]'); if (m) { const list = cur(); openViewer(list, Number(m.dataset.mi), { download }); }
  });
  const cur = () => getMedia().filter((m) => (!bf || m.boardId === bf) && (tf === 'all' || m.type === tf) && (showVideo || m.type !== 'video'))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt || a.idx - b.idx);
  const up = () => {
    const bs = boardsList().filter((b) => getMedia().some((m) => m.boardId === b.id));
    $('#aB', el).innerHTML = `<button class="chip ${!bf ? 'on' : ''}" data-bf="">모든 수업</button>` + bs.map((b) => `<button class="chip ${bf === b.id ? 'on' : ''}" data-bf="${esc(b.id)}">${esc(b.title)}</button>`).join('');
    $('#aT', el).innerHTML = showVideo ? [['all', '사진 + 영상'], ['image', '사진만'], ['video', '영상만']].map(([k, n]) => `<button class="chip sm ${tf === k ? 'on' : ''}" data-tf="${k}">${n}</button>`).join('') : '';
    const list = cur();
    if (!list.length) { $('#aG', el).innerHTML = emptyHtml('img/empty-album.png', '사진첩이 아직 비어 있어요', '수업 보드에 올린 사진과 영상이\n이곳에 저절로 모여요.'); return; }
    const byM = {}; list.forEach((m, i) => { const k = monthKey(m.date); (byM[k] = byM[k] || []).push([m, i]); });
    $('#aG', el).innerHTML = Object.keys(byM).sort().reverse().map((k) => {
      const arr = byM[k]; const v = arr.filter(([m]) => m.type === 'video').length;
      return `<div class="dayhead"><span class="h">${monthLabel(k)}</span><span class="muted">사진 ${arr.length - v} · 영상 ${v}</span></div>
        <div class="agrid">${arr.map(([m, i]) => `<button class="acell" data-mi="${i}" aria-label="${m.type === 'video' ? '영상' : '사진'} 크게 보기">${m.thumb ? `<img src="${esc(m.thumb)}" alt="" loading="lazy">` : '<span class="vph"></span>'}${m.type === 'video' ? `<span class="badge dur">▶ ${fmtDur(m.dur)}</span>` : ''}</button>`).join('')}</div>`;
    }).join('');
  };
  return { update: up };
}

// ---------- 쪽지·채팅 공용 ----------
export function msgHtml(m, me) {
  const mine = m.from === me; const now = new Date(); const sched = m.deliverAt > now;
  return `<div class="msg ${mine ? 'me' : ''} ${sched ? 'sched' : ''}">
    ${m.kind === 'note' && m.title ? `<b class="ntitle">${esc(m.title)}</b>` : ''}<div class="mtext">${esc(m.text)}</div>
    <div class="mmeta">${sched ? `${fmtWhen(m.deliverAt)} 전달 예정 · <button class="link-btn xs" data-cancel="${esc(m.id)}">취소</button>` : fmtWhen(m.deliverAt)}</div></div>`;
}
export function composeHtml(tab, open, st) {
  const nx = nextOpen(new Date(), st);
  return `<form class="compose" id="cmp">
    ${tab === 'note' ? '<label class="sr" for="cmpT">쪽지 제목</label><input id="cmpT" name="title" maxlength="60" placeholder="쪽지 제목">' : ''}
    <div class="row"><label class="sr" for="cmpX">내용</label><textarea id="cmpX" name="text" rows="${tab === 'note' ? 3 : 1}" maxlength="2000" placeholder="${tab === 'note' ? '쪽지 내용' : '메시지를 써요'}" required></textarea></div>
    <div class="row between wrap"><div class="chips">${open ? '<button type="button" class="chip on" data-when="now">지금 보내기</button>' : ''}
      <button type="button" class="chip ${open ? '' : 'on'}" data-when="next">${fmtWhen(nx)} 예약</button><button type="button" class="chip" data-when="custom">직접 고르기</button>
      <input type="datetime-local" name="at" hidden></div><button class="btn primary">${open ? '보내기' : '예약 보내기'}</button></div></form>`;
}
export function bindCompose(root, tab, st, send) {
  const f = $('#cmp', root); if (!f) return;
  let when = inHours(new Date(), st) ? 'now' : 'next';
  f.addEventListener('click', (e) => {
    const c = e.target.closest('[data-when]'); if (!c) return;
    when = c.dataset.when; $$('[data-when]', f).forEach((x) => x.classList.toggle('on', x === c));
    f.at.hidden = when !== 'custom'; f.querySelector('.btn.primary').textContent = when === 'now' ? '보내기' : '예약 보내기';
  });
  f.text.addEventListener('keydown', (e) => { if (tab === 'chat' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const text = f.text.value.trim(); if (!text) return;
    let deliverAt = new Date();
    if (when === 'now' && !inHours(new Date(), st)) when = 'next';
    if (when === 'next') deliverAt = nextOpen(new Date(), st);
    if (when === 'custom') {
      const v = f.at.value ? new Date(f.at.value) : null;
      if (!v || v <= new Date()) { toast('앞으로의 시간을 골라 주세요'); return; }
      if (!inHours(v, st)) { toast('소통 시간 안의 시간을 골라 주세요'); return; }
      deliverAt = v;
    }
    const btn = f.querySelector('.btn.primary'); btn.disabled = true;
    try {
      await send({ kind: tab, text, title: f.title ? f.title.value.trim() : '', deliverAt });
      f.text.value = ''; if (f.title) f.title.value = '';
      if (deliverAt > new Date(Date.now() + 60000)) toast(`${fmtWhen(deliverAt)}에 전해져요`);
    } catch (err) { console.error(err); toast('보내지 못했어요. 잠시 뒤 다시 해 주세요.'); }
    btn.disabled = false;
  };
}

// ---------- 창들 ----------
function newBoardForm() { boardForm(null); }
function boardForm(b) {
  const subs = ['체육', '미술', '과학', '음악', '국어', '수학', '사회', '체험학습', '자치'];
  openModal(`<h2 class="h">${b ? '보드 고치기' : '새 수업 보드'}</h2><form class="stack" id="bf">
    <label class="fld"><span>수업 이름</span><input name="title" required maxlength="60" value="${esc(b?.title || '')}" placeholder="표현활동 — 몸으로 쓰는 이야기"></label>
    <label class="fld"><span>과목</span><input name="subject" list="subjList" maxlength="20" value="${esc(b?.subject || '')}" placeholder="체육"><datalist id="subjList">${subs.map((s) => `<option value="${s}">`).join('')}</datalist></label>
    <label class="fld"><span>한 줄 소개</span><input name="desc" maxlength="120" value="${esc(b?.desc || '')}"></label>
    <label class="fld"><span>시작 날짜</span><input name="start" type="date" value="${esc(b?.startDate || ymd())}"></label>
    <div class="row between">${b ? '<button type="button" class="btn ghost-d" id="bfDel">보드 지우기</button>' : '<span></span>'}<span class="row"><button type="button" class="btn" data-close>취소</button><button class="btn primary">${b ? '저장' : '만들기'}</button></span></div></form>`, {
    onMount: (m, close) => {
      m.querySelector('#bf').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        const d = { title: f.title.value.trim(), subject: f.subject.value.trim(), desc: f.desc.value.trim(), startDate: f.start.value || ymd() };
        if (b) { await DB.update('boards/' + b.id, d); close(); toast('저장했어요'); return; }
        const id = await DB.add('boards', { ...d, createdAt: new Date(), lastDate: d.startDate, pub: ctx.settings.rangeMode !== 'perBoard', studentPerm: 'off', bg: 'cork' });
        close(); location.hash = '#/board/' + id;
      };
      const del = m.querySelector('#bfDel');
      if (del) del.onclick = async () => {
        if (!(await confirmBox(`"${b.title}" 보드와 안의 기록·사진·영상을 모두 지울까요? 되돌릴 수 없어요.`, '모두 지우기'))) return;
        const ps = T.posts.filter((p) => p.boardId === b.id);
        for (const p of ps) await deletePost(p);
        await DB.batch([{ type: 'del', path: 'boards/' + b.id }, { type: 'del', path: 'keys/' + b.id }]);
        if (b.bgPath) DB.removeFile(b.bgPath);
        close(); location.hash = '#/boards'; toast('지웠어요');
      };
    }
  });
}

function qrModal(type, item) {
  const id = item.id;
  const durs = [[20, '20분'], [40, '40분'], [60 * 10, '오늘 하루'], [60 * 24 * 7, '1주일']];
  let unsubs = [];
  const close = openModal(`<div class="qrwrap"><div class="qrleft"><span class="small">태블릿·웨일북 카메라로 찍어요</span><div id="qrBox"></div>
      <b class="h qrname">${esc(type === 'board' ? item.title : '오늘의 수다')}</b><div class="timer"><span class="small">자동으로 닫히기까지</span><b class="h" id="qrLeft">--:--</b></div></div>
    <div class="qrright stack"><div class="row between"><h2 class="h">학생 QR 열기</h2><button class="btn sm" data-close aria-label="창 닫기">닫기</button></div>
      ${type === 'board' ? `<b>학생이 할 수 있는 것</b><div class="stack" id="qPerm">${PERMS.filter((p) => p.key !== 'off').map((p) => `<label class="radio"><input type="radio" name="qp" value="${p.key}"><span><b>${p.name}</b><br><span class="muted small">${p.desc}</span></span></label>`).join('')}</div>` : '<p class="muted small">학생은 질문을 보고 자기 생각을 남기고, 친구들 답에 공감을 누를 수 있어요.</p>'}
      <b>열어 둘 시간</b><div class="chips" id="qDur">${durs.map(([m, n]) => `<button type="button" class="chip" data-min="${m}">${n}</button>`).join('')}</div>
      <b>들어온 학생 <span id="qCnt">0</span></b><div class="nums" id="qJoined"></div>
      <div class="row"><button class="btn grow" id="qNew">새 QR로 바꾸기</button><button class="btn grow danger" id="qClose">지금 닫기</button></div></div></div>`, { wide: true });
  const m = $('.modal:last-of-type') || document.querySelector('.modal');
  const root = [...document.querySelectorAll('.modal')].pop();
  let key = null; let exp = null; let members = [];
  const link = () => `${baseUrl()}?r=${encodeURIComponent(ctx.roomId)}&${type === 'board' ? 'b' : 's'}=${encodeURIComponent(id)}&k=${key}${mockQ()}${connQ()}`;
  const draw = () => {
    const valid = key && exp && exp > new Date();
    $('#qrBox', root).innerHTML = valid ? qrSvg(link(), 250) + `<a class="small qrlink" href="${esc(link())}" target="_blank" rel="noopener">학생 주소 열어 보기</a>` : '<div class="qrclosed">닫혀 있어요<br><span class="small">열어 둘 시간을 고르면 열려요</span></div>';
    const roster = ctx.settings.roster || [];
    const joined = new Set(members.filter((x) => x.key === key && x.no).map((x) => x.no));
    $('#qCnt', root).textContent = `${joined.size}${roster.length ? ' / ' + roster.length : ''}`;
    $('#qJoined', root).innerHTML = (roster.length ? roster : [...joined].map((no) => ({ no }))).map((r) => `<span class="num ${joined.has(r.no) ? 'ok' : ''}">${r.no}</span>`).join('');
  };
  const tick = () => {
    const el = $('#qrLeft', root); if (!el) { clearInterval(iv); return; }
    if (!exp || exp <= new Date()) { el.textContent = '닫힘'; return; }
    const s = Math.floor((exp - new Date()) / 1000); const h = Math.floor(s / 3600);
    el.textContent = h ? `${h}시간 ${Math.floor((s % 3600) / 60)}분` : `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    if (s <= 0) draw();
  };
  const iv = setInterval(tick, 1000);
  const setKey = async (newKey, minutes) => {
    key = newKey || key || rid(8); exp = new Date(Date.now() + minutes * 60000);
    await DB.set('keys/' + id, { key, expiresAt: exp, type });
    if (type === 'board' && (item.studentPerm || 'off') === 'off') { await DB.update('boards/' + id, { studentPerm: 'view' }); item.studentPerm = 'view'; syncPerm(); }
    draw(); tick();
  };
  const syncPerm = () => { $$('#qPerm input', root).forEach((r) => { r.checked = r.value === (item.studentPerm || 'view'); r.closest('.radio').classList.toggle('on', r.checked); }); };
  if (type === 'board') {
    syncPerm();
    $('#qPerm', root).onchange = async (e) => { item.studentPerm = e.target.value; syncPerm(); await DB.update('boards/' + id, { studentPerm: e.target.value }); };
  }
  $('#qDur', root).onclick = (e) => { const c = e.target.closest('[data-min]'); if (!c) return; $$('#qDur .chip', root).forEach((x) => x.classList.toggle('on', x === c)); setKey(null, Number(c.dataset.min)); };
  $('#qNew', root).onclick = () => setKey(rid(8), exp && exp > new Date() ? Math.max(1, (exp - new Date()) / 60000) : 40);
  $('#qClose', root).onclick = async () => { exp = new Date(); await DB.set('keys/' + id, { key: key || rid(8), expiresAt: exp, type }); draw(); tick(); toast('QR을 닫았어요'); };
  (async () => {
    const k = await DB.get('keys/' + id).catch(() => null);
    if (k && k.expiresAt > new Date()) { key = k.key; exp = k.expiresAt; draw(); tick(); }
    else { $$('#qDur .chip', root)[1].classList.add('on'); await setKey(rid(8), 40); }
    unsubs.push(DB.watch('members', { where: [['tid', '==', id]] }, (r) => { members = r; draw(); }));
  })();
  const obs = new MutationObserver(() => { if (!document.body.contains(root)) { unsubs.forEach((f) => f()); clearInterval(iv); obs.disconnect(); } });
  obs.observe(document.body, { childList: true });
}

function bgModal(b) {
  let pick = b.bgUrl ? 'upload' : (b.bg || 'cork'); let upFile = null; let upPreview = b.bgUrl || '';
  openModal(`<h2 class="h">보드 배경 바꾸기</h2><div class="bgpick"><div class="bgprev" id="bgPrev"><div class="veil"></div><div class="bgcards"><span></span><span></span><span></span></div></div>
    <div class="stack"><label class="dropzone"><input type="file" accept="image/*" id="bgFile" hidden><b>내 사진 올리기</b><span class="muted small">눌러서 골라요 · 가로로 긴 사진이 잘 어울려요</span></label>
    <b>기본 배경</b><div class="bggrid">${BG_PRESETS.map((p) => `<button type="button" class="bgsw" data-bg="${p.key}"><span style="${p.url ? `background-image:url('${p.url}')` : 'background:#FBF6EA'}"></span>${p.name}</button>`).join('')}</div>
    <div class="row end"><button class="btn" data-close>취소</button><button class="btn primary" id="bgSave">이 배경으로 저장</button></div></div></div>`, {
    wide: true,
    onMount: (m, close) => {
      const prev = () => {
        const url = pick === 'upload' ? upPreview : (BG_PRESETS.find((p) => p.key === pick)?.url || '');
        m.querySelector('#bgPrev').style.backgroundImage = url ? `url("${url}")` : 'none';
        $$('.bgsw', m).forEach((s) => s.classList.toggle('on', s.dataset.bg === pick));
      };
      m.querySelector('.bggrid').onclick = (e) => { const s = e.target.closest('[data-bg]'); if (s) { pick = s.dataset.bg; prev(); } };
      m.querySelector('#bgFile').onchange = (e) => { upFile = e.target.files[0]; if (upFile) { upPreview = URL.createObjectURL(upFile); pick = 'upload'; prev(); } };
      m.querySelector('#bgSave').onclick = async (e) => {
        e.target.disabled = true;
        try {
          if (pick === 'upload' && upFile) {
            const r = await resizeImage(upFile, 2200, 0.82);
            const path = `bg/${b.id}/${Date.now()}.jpg`;
            const up = await DB.upload(path, r.blob);
            if (b.bgPath) DB.removeFile(b.bgPath);
            await DB.update('boards/' + b.id, { bg: 'upload', bgUrl: up.url, bgPath: up.path });
          } else if (pick !== 'upload') {
            if (b.bgPath) DB.removeFile(b.bgPath);
            await DB.update('boards/' + b.id, { bg: pick, bgUrl: '', bgPath: '' });
          }
          close(); toast('배경을 바꿨어요');
        } catch (err) { console.error(err); e.target.disabled = false; toast('배경을 저장하지 못했어요'); }
      };
      prev();
    }
  });
}

function attachSuda(s, answers) {
  if (!answers.length) { toast('아직 올라온 답이 없어요'); return; }
  openModal(`<h2 class="h">수업 보드에 붙이기</h2><form class="stack" id="af"><label class="fld"><span>붙일 보드</span><select name="b" required>${T.boards.map((b) => `<option value="${esc(b.id)}" ${b.id === s.boardId ? 'selected' : ''}>${esc(b.title)}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" name="names" ${s.showNames ? 'checked' : ''}> 학생 번호와 이름도 같이 붙이기</label>
    <p class="muted small">답 ${answers.length}개가 글 하나로 정리되어 그날 기록으로 올라가요.</p>
    <div class="row end"><button type="button" class="btn" data-close>취소</button><button class="btn primary">붙이기</button></div></form>`, {
    onMount: (m, close) => {
      m.querySelector('#af').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target; const board = T.boards.find((b) => b.id === f.b.value);
        if (!board) { toast('먼저 수업 보드를 만들어 주세요'); return; }
        const text = `[오늘의 수다] ${s.question}\n\n` + [...answers].sort((a, b) => a.no - b.no).map((a) => (f.names.checked ? `${a.no}번 ${a.name}: ` : '· ') + a.text).join('\n');
        await createPost({ board, text, link: '', files: [], date: s.date, hidden: false, tags: [], asTeacher: true, myName, settings: ctx.settings });
        close(); toast('수업 보드에 붙였어요');
      };
    }
  });
}

function multiNote(parents) {
  if (!parents.length) { toast('승인된 학부모가 없어요'); return; }
  const st = ctx.settings;
  openModal(`<h2 class="h">여러 가정에 쪽지 쓰기</h2><div class="stack"><div class="row between"><b>받는 가정</b><button type="button" class="link-btn" id="mnAll">모두 고르기</button></div>
    <div class="chips" id="mnTo">${parents.map((p) => `<button type="button" class="chip" data-p="${esc(p.id)}">${esc(p.childNo)} ${esc(p.childName)} ${esc(p.relation || '')}</button>`).join('')}</div>
    <div id="mnBox">${composeHtml('note', inHours(new Date(), st), st)}</div></div>`, {
    wide: true,
    onMount: (m, close) => {
      const sel = new Set();
      m.querySelector('#mnTo').onclick = (e) => { const c = e.target.closest('[data-p]'); if (!c) return; sel.has(c.dataset.p) ? sel.delete(c.dataset.p) : sel.add(c.dataset.p); c.classList.toggle('on'); };
      m.querySelector('#mnAll').onclick = () => { parents.forEach((p) => sel.add(p.id)); $$('#mnTo .chip', m).forEach((c) => c.classList.add('on')); };
      bindCompose(m, 'note', st, async (payload) => {
        if (!sel.size) { toast('받는 가정을 골라 주세요'); throw new Error('no target'); }
        const ops = [];
        for (const pid of sel) {
          const p = parents.find((x) => x.id === pid);
          ops.push({ type: 'set', path: `threads/${pid}/msgs/${DB.newId('x')}`, data: { ...payload, from: 'teacher', authorUid: ctx.user.uid, createdAt: new Date() } });
          ops.push({ type: 'set', path: 'threads/' + pid, merge: true, data: { parentUid: pid, childNo: p.childNo, label: `${p.childName} ${p.relation || ''}`, lastText: payload.title || payload.text, lastAt: payload.deliverAt, lastFrom: 'teacher' } });
        }
        await DB.batch(ops); close(); toast(`${sel.size}가정에 보냈어요`);
      });
    }
  });
}

// ---------- 방 ----------
function newRoomForm() {
  openModal(`<h2 class="h">새 방 만들기</h2><form class="stack" id="rf">
    <label class="fld"><span>방 이름</span><input name="n" required maxlength="40" placeholder="예: 동계 세미나 발표"></label>
    <label class="radio on"><input type="radio" name="k" value="event" checked><span><b>발표·연수용 방</b><br><span class="muted small">수업 보드와 오늘의 수다만 있어요. 참가자는 QR로 들어와요.</span></span></label>
    <label class="radio"><input type="radio" name="k" value="class"><span><b>반 방</b><br><span class="muted small">학부모 가입·알림장·쪽지·채팅까지 모두 있는 방이에요.</span></span></label>
    <div class="row end"><button type="button" class="btn" data-close>취소</button><button class="btn primary">만들기</button></div></form>`, {
    onMount: (m, close) => {
      m.querySelector('#rf').onchange = () => $$('.radio', m).forEach((r) => r.classList.toggle('on', r.querySelector('input').checked));
      m.querySelector('#rf').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target; const name = f.n.value.trim(); const kind = f.k.value;
        const rid = await S.add('rooms', { name, kind, createdAt: new Date() });
        await S.set(`rooms/${rid}/config/settings`, { ...mergeSettings(null), className: name, rangeMode: 'perBoard' });
        localStorage.setItem('chagok-teacher-room', rid); close(); location.hash = '#/boards'; location.reload();
      };
    }
  });
}

async function deleteRoom() {
  if (T.rooms.length <= 1) { toast('방이 하나뿐이라 지울 수 없어요. 새 방을 먼저 만들어 주세요.'); return; }
  if (!(await confirmBox(`"${ctx.room.name}" 방과 그 안의 보드·기록·사진·영상·수다·학부모 정보를 모두 지울까요? 되돌릴 수 없어요.`, '방 모두 지우기'))) return;
  toast('지우는 중이에요. 창을 닫지 말아 주세요.', 8000);
  for (const p of T.posts) await deletePost(p);
  for (const b of T.boards) if (b.bgPath) DB.removeFile(b.bgPath);
  const ops = [];
  const add = async (col) => (await DB.list(col).catch(() => [])).forEach((d) => ops.push({ type: 'del', path: `${col}/${d.id}` }));
  for (const c of ['boards', 'media', 'comments', 'keys', 'members', 'notices', 'acks', 'parents']) await add(c);
  for (const sd of T.sudas) { await add(`sudas/${sd.id}/answers`); await add(`sudas/${sd.id}/likes`); ops.push({ type: 'del', path: 'sudas/' + sd.id }); }
  for (const t of T.threads) { await add(`threads/${t.id}/msgs`); ops.push({ type: 'del', path: 'threads/' + t.id }); }
  ops.push({ type: 'del', path: 'config/settings' });
  await DB.batch(ops);
  await S.del('rooms/' + ctx.roomId);
  localStorage.removeItem('chagok-teacher-room'); location.hash = '#/boards'; location.reload();
}
