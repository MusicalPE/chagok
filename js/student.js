// 차곡! 학생 화면 (QR로 들어옴, 익명 로그인)
import { $, $$, esc, toast, fmtDay, bgUrl, confirmBox } from './util.js';
import { S, DB, ctx, keep, cleanup, mergeSettings, studentLink, baseUrl } from './app.js';
import { wallHtml, bindWall, openPostForm, emptyHtml } from './components.js';

const type = studentLink.b ? 'board' : 'suda';
const tid = studentLink.b || studentLink.s;
const key = studentLink.k;
const LS = 'chagok-student-' + tid;

function closedScreen(msg) {
  cleanup();
  document.body.className = 'student-body';
  $('#app').innerHTML = `<main class="landing"><img class="land-logo sm" src="img/logo-vertical.png" alt="차곡!"><h1 class="h">${esc(msg)}</h1><p class="muted">선생님께 QR을 다시 열어 달라고 말해요.</p><button class="btn" id="again">다시 해 보기</button></main>`;
  $('#again').onclick = () => location.reload();
}

export async function startStudent() {
  document.body.className = 'student-body';
  $('#app').innerHTML = '<div class="loading">들어가는 중…</div>';
  const uid = ctx.user.uid;
  let me = await DB.get('members/' + uid).catch(() => null);
  if (!me || me.tid !== tid || me.key !== key) {
    try {
      await DB.set('members/' + uid, { target: type, tid, key, no: null, name: '', at: new Date() });
      me = await DB.get('members/' + uid);
    } catch (e) { console.error(e); return closedScreen('QR이 닫혔거나 바뀌었어요'); }
  }
  ctx.member = me;
  try { ctx.settings = mergeSettings(await DB.get('config/settings')); } catch (e) { return closedScreen('들어갈 수 없어요'); }
  if (!me.no) return pickNumber();
  return type === 'board' ? boardScreen() : sudaScreen();
}

function topbar(title) {
  return `<header class="sbar"><div class="row"><span class="h logo-y">차곡!</span><span class="stitle ell">${esc(title)}</span></div>
    <div class="row"><span>${esc(ctx.member.no)}번 ${esc(ctx.member.name)}</span><button class="btn sm ghost" id="sOut">나가기</button></div></header>`;
}
function bindOut() {
  $('#sOut').onclick = async () => {
    if (!(await confirmBox('나갈까요? 다음 친구가 이 기기로 들어올 수 있어요.', '나가기'))) return;
    localStorage.removeItem(LS); cleanup(); await S.signOut();
  };
}

async function pickNumber() {
  cleanup();
  const roster = ctx.settings.roster || [];
  const target = type === 'board' ? await DB.get('boards/' + tid).catch(() => null) : await DB.get('sudas/' + tid).catch(() => null);
  $('#app').innerHTML = `<main class="spick"><div class="row between"><span class="h logo-g">차곡!</span><span class="muted">${esc(ctx.settings.className)}</span></div>
    <div class="sban"><span class="small">지금 들어온 곳</span><b class="h">${esc(type === 'board' ? target?.title || '수업 보드' : '오늘의 수다')}</b>${type === 'suda' && target ? `<span>${esc(target.question)}</span>` : ''}</div>
    <h1 class="h">내 번호를 눌러요</h1><div class="pickgrid" id="pg"></div>
    <p class="muted center small">회색 번호는 이미 다른 기기에서 들어온 친구예요. 내 번호가 회색이면 선생님께 말해요.</p>
    ${roster.length ? '' : '<form class="row center" id="pickf"><label class="sr" for="pfn">번호</label><input id="pfn" name="no" type="number" min="1" max="60" placeholder="번호" required><label class="sr" for="pfm">이름</label><input id="pfm" name="nm" placeholder="이름" required maxlength="10"><button class="btn primary">들어가기</button></form>'}</main>`;
  const choose = async (no, name) => {
    await DB.update('members/' + ctx.user.uid, { no, name });
    ctx.member = { ...ctx.member, no, name };
    localStorage.setItem(LS, String(no));
    type === 'board' ? boardScreen() : sudaScreen();
  };
  if (!roster.length) {
    $('#pickf').onsubmit = (e) => { e.preventDefault(); choose(Number(e.target.no.value), e.target.nm.value.trim()); };
    return;
  }
  keep(DB.watch('members', { where: [['tid', '==', tid]] }, (list) => {
    const taken = new Set(list.filter((m) => m.key === key && m.no && m.id !== ctx.user.uid).map((m) => m.no));
    $('#pg').innerHTML = roster.map((r) => `<button class="pickbtn ${taken.has(r.no) ? 'taken' : ''}" data-no="${r.no}" ${taken.has(r.no) ? 'disabled' : ''}><span class="h">${r.no}</span><span>${esc(r.name)}</span></button>`).join('');
  }));
  $('#pg').onclick = (e) => { const b = e.target.closest('[data-no]'); if (!b || b.disabled) return; const r = roster.find((x) => x.no === Number(b.dataset.no)); choose(r.no, r.name); };
}

function boardScreen() {
  cleanup();
  let board = null; let posts = []; let cms = []; let sig = '';
  $('#app').innerHTML = `<div id="shead"></div><div class="sbanner" id="sb"></div>
    <div class="spost" id="spost" hidden><button class="btn primary big" id="myPost">+ 내 기록 올리기</button></div>
    <div class="wallbg student" id="wallbg"><div class="veil"></div><div class="wallin" id="wall"></div></div>`;
  const perm = () => board?.studentPerm || 'off';
  const render = () => {
    if (!board) return;
    if (perm() === 'off') return closedScreen('선생님이 이 보드를 닫았어요');
    $('#shead').innerHTML = topbar(board.title); bindOut();
    $('#sb').textContent = { view: '오늘은 친구들 기록을 볼 수 있어요.', comment: '오늘은 댓글까지 쓸 수 있어요. 친구 기록에 응원의 말을 남겨 보세요.', post: '오늘은 내 기록도 올릴 수 있어요. 사진, 영상, 글, 링크 모두 좋아요.' }[perm()] || '';
    $('#spost').hidden = perm() !== 'post';
    const u = bgUrl(board); $('#wallbg').style.backgroundImage = u ? `url("${u}")` : 'none';
    const nsig = JSON.stringify([perm(), posts.map((p) => [p.id, p.text, p.link, (p.media || []).length]), cms.map((c) => c.id)]);
    if (nsig === sig) return; sig = nsig;
    const wall = $('#wall'); const saved = {}; $$('input[id]', wall).forEach((i) => { if (i.value) saved[i.id] = i.value; });
    const fid = document.activeElement?.id;
    wall.innerHTML = posts.length ? wallHtml(posts, { uid: ctx.user.uid, comments: cms, canComment: ['comment', 'post'].includes(perm()), canPost: perm() === 'post', showVideo: true, addCard: perm() === 'post' ? 'today' : '' })
      : emptyHtml('img/empty-board.png', '아직 기록이 없어요', '선생님이 올린 기록이 여기에 보여요.');
    for (const k in saved) { const i = wall.querySelector('#' + CSS.escape(k)); if (i) i.value = saved[k]; }
    if (fid) wall.querySelector('#' + CSS.escape(fid))?.focus();
  };
  const myName = () => `${ctx.member.no}번 ${ctx.member.name}`;
  $('#myPost').onclick = () => openPostForm({ board, asTeacher: false, myName, settings: ctx.settings });
  bindWall($('#wall'), () => posts, { uid: ctx.user.uid, myName, canPost: true, onAdd: () => openPostForm({ board, asTeacher: false, myName, settings: ctx.settings }), onEdit: (p) => openPostForm({ board, post: p, asTeacher: false, myName, settings: ctx.settings }) });
  const err = () => closedScreen('QR이 닫혔어요');
  keep(DB.watchDoc('boards/' + tid, (b) => { board = b; if (!b) return closedScreen('보드를 찾을 수 없어요'); render(); }, err));
  keep(DB.watch('posts', { where: [['boardId', '==', tid]] }, (r) => { posts = r; render(); }, err));
  keep(DB.watch('comments', { where: [['boardId', '==', tid]] }, (r) => { cms = r; render(); }, () => {}));
}

function sudaScreen() {
  cleanup();
  let suda = null; let answers = []; let likes = [];
  $('#app').innerHTML = `<div id="shead"></div><main class="sudas"><section class="sudaw"><div class="row"><img src="img/suda-logo.png" alt="오늘의 수다" class="sudalogo"><span class="muted" id="sDate"></span></div>
    <h1 class="h" id="sQ"></h1><form class="stack" id="sF"><label class="fld"><span>내 생각</span><textarea id="sT" name="t" rows="5" maxlength="500" required></textarea></label>
    <div class="row between"><span class="muted small" id="sNote"></span><button class="btn primary big" id="sGo">수다 보내기</button></div></form></section>
    <aside class="sudaf"><b>친구들의 수다</b><div class="stack" id="sList"></div></aside></main>`;
  const mineId = ctx.user.uid;
  $('#sF').onsubmit = async (e) => {
    e.preventDefault(); const t = e.target.t.value.trim(); if (!t) return;
    $('#sGo').disabled = true;
    try { await DB.set(`sudas/${tid}/answers/${mineId}`, { text: t, no: ctx.member.no, name: ctx.member.name, at: new Date() }); toast('보냈어요. 고치고 싶으면 다시 보내면 돼요'); }
    catch (err) { console.error(err); toast('보내지 못했어요. 수다가 닫혔을 수 있어요'); }
    $('#sGo').disabled = false;
  };
  $('#sList').onclick = async (e) => {
    const b = e.target.closest('[data-like]'); if (!b) return;
    const lid = `${b.dataset.like}_${mineId}`;
    try {
      if (likes.some((l) => l.id === lid)) await DB.del(`sudas/${tid}/likes/${lid}`);
      else await DB.set(`sudas/${tid}/likes/${lid}`, { aid: b.dataset.like, uid: mineId, at: new Date() });
    } catch (err) { toast('지금은 공감을 누를 수 없어요'); }
  };
  let filled = false;
  const render = () => {
    if (!suda) return;
    $('#shead').innerHTML = topbar('오늘의 수다'); bindOut();
    $('#sDate').textContent = fmtDay(suda.date);
    $('#sQ').textContent = suda.question;
    const mine = answers.find((a) => a.id === mineId);
    if (mine && !filled) { $('#sT').value = mine.text; filled = true; }
    $('#sT').disabled = !suda.open; $('#sGo').disabled = !suda.open;
    $('#sNote').textContent = !suda.open ? '선생님이 수다를 닫았어요' : suda.showNames ? '선생님이 이름을 보이게 해 두었어요' : '이름은 친구들에게 보이지 않아요';
    const colors = ['#FFFFFF', '#FDF0D2', '#DCEEDF', '#E3ECF6'];
    $('#sList').innerHTML = answers.filter((a) => a.id !== mineId).sort((a, b) => b.at - a.at).map((a, i) => {
      const n = likes.filter((l) => l.aid === a.id).length; const on = likes.some((l) => l.id === `${a.id}_${mineId}`);
      return `<div class="talk"><div class="bubble" style="background:${colors[i % 4]}">${esc(a.text)}</div><div class="row between small"><b>${suda.showNames ? `${esc(a.no)}번 ${esc(a.name)}` : '친구'}</b><button class="chip sm ${on ? 'on' : ''}" data-like="${esc(a.id)}">공감 ${n}</button></div></div>`;
    }).join('') || '<p class="muted small">아직 다른 친구의 수다가 없어요</p>';
  };
  const err = () => closedScreen('QR이 닫혔어요');
  keep(DB.watchDoc('sudas/' + tid, (s) => { suda = s; if (!s) return closedScreen('수다를 찾을 수 없어요'); render(); }, err));
  keep(DB.watch(`sudas/${tid}/answers`, {}, (r) => { answers = r; render(); }, err));
  keep(DB.watch(`sudas/${tid}/likes`, {}, (r) => { likes = r; render(); }, () => {}));
}
