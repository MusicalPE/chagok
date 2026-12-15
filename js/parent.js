// 차곡! 학부모 화면 (구글 로그인 + 선생님 승인)
import { $, $$, esc, toast, fmtDay, fmtWhen, inHours, nextOpen, hoursOf, minToHHMM, confirmBox } from './util.js';
import { S, DB, ctx, keep, cleanup, mergeSettings, logout } from './app.js';
import { wallHtml, bindWall, emptyHtml } from './components.js';
import { albumView, msgHtml, composeHtml, bindCompose } from './teacher.js';

const P = { notices: [], acks: [], boards: [], postsA: [], postsC: [], cmA: [], cmC: [], mdA: [], mdC: [], msgs: [] };
let view = null; let tm = null;
const uniq = (a, b) => { const m = new Map(); [...a, ...b].forEach((x) => m.set(x.id, x)); return [...m.values()]; };

export function startParent() {
  document.body.className = 'parent-body';
  keep(DB.watchDoc('parents/' + ctx.user.uid, (p) => {
    const prev = ctx.parent?.status; ctx.parent = p;
    if (!p) return joinForm();
    if (p.status === 'pending') return waitScreen('선생님 승인을 기다리고 있어요', '선생님이 확인하시면 바로 볼 수 있어요. 이 화면을 닫았다가 나중에 다시 열어도 돼요.', true);
    if (p.status === 'rejected') return waitScreen('가입이 승인되지 않았어요', '자녀 정보가 맞는지 선생님께 확인해 주세요.', true);
    if (p.status === 'approved' && prev !== 'approved') mainScreen();
  }, () => joinForm()));
}

function shell(inner) {
  $('#app').innerHTML = `<div class="pwrap"><header class="pbar"><div class="row between"><span class="h logo-y">차곡!</span><button class="btn sm ghost" id="pOut">로그아웃</button></div>${inner}</header><main id="pview"></main></div>`;
  $('#pOut').onclick = logout;
}

function joinForm() {
  shell('<p class="small">가입 신청</p>');
  $('#pview').innerHTML = `<div class="pjoin stack"><img src="img/logo-vertical.png" alt="차곡!" class="land-logo sm">
    <p class="muted">아이들 사진과 영상이 있어서, 선생님이 확인한 학부모님만 볼 수 있어요.</p>
    <div class="card stack"><b>1. 구글로 로그인 <span class="green">완료</span></b><span class="muted small">${esc(ctx.user.email)}</span></div>
    <form class="card stack" id="jf"><b>2. 자녀와 관계</b>
      <div class="row"><label class="fld grow"><span>자녀 번호</span><input name="no" type="number" min="1" max="60" required inputmode="numeric"></label><label class="fld grow2"><span>자녀 이름</span><input name="nm" required maxlength="10"></label></div>
      <div class="chips" id="rel">${['어머니', '아버지', '보호자'].map((r, i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-r="${r}">${r}</button>`).join('')}</div>
      <button class="btn primary big">선생님께 가입 신청</button></form>
    <div class="card stack"><b>3. 선생님 승인</b><span class="muted small">선생님이 승인해야 가입이 끝나요. 승인 전에는 알림장·수업 기록·선생님과의 대화 모두 열리지 않아요.</span></div>
    <p class="muted small center">사진·영상은 보기만 할 수 있고, 다른 곳에 올리지 말아 주세요.</p></div>`;
  let rel = '어머니';
  $('#rel').onclick = (e) => { const c = e.target.closest('[data-r]'); if (!c) return; rel = c.dataset.r; $$('#rel .chip').forEach((x) => x.classList.toggle('on', x === c)); };
  $('#jf').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    try {
      await DB.set('parents/' + ctx.user.uid, { email: ctx.user.email, displayName: ctx.user.name || '', childNo: Number(f.no.value), childName: f.nm.value.trim(), relation: rel, status: 'pending', createdAt: new Date() });
    } catch (err) { console.error(err); toast('신청하지 못했어요. 잠시 뒤 다시 해 주세요.'); }
  };
}

function waitScreen(title, body, canCancel) {
  cleanup(); startParentWatchOnly();
  shell('');
  $('#pview').innerHTML = `<div class="pjoin stack center"><img src="img/empty-after-hours.png" alt="" class="waitimg"><h1 class="h">${esc(title)}</h1><p class="muted">${esc(body)}</p>
    ${canCancel ? '<button class="btn" id="redo">신청 내용 다시 쓰기</button>' : ''}</div>`;
  const r = $('#redo'); if (r) r.onclick = async () => { if (await confirmBox('신청을 지우고 다시 쓸까요?', '다시 쓰기')) await DB.del('parents/' + ctx.user.uid); };
}
function startParentWatchOnly() {
  keep(DB.watchDoc('parents/' + ctx.user.uid, (p) => {
    const prev = ctx.parent?.status; ctx.parent = p;
    if (!p) return joinForm();
    if (p.status === 'approved' && prev !== 'approved') mainScreen();
  }));
}

function mainScreen() {
  cleanup(); startParentWatchOnly();
  const me = ctx.parent; const ck = 'c' + me.childNo;
  shell(`<div class="small">${esc(ctx.settings.className || '')} · ${esc(me.childNo)}번 ${esc(me.childName)} ${esc(me.relation)}</div><nav class="ptabs" id="ptabs"></nav>`);
  const sched = () => { clearTimeout(tm); tm = setTimeout(() => { tabs(); view?.update?.(); }, 40); };
  const subs = [];
  const resub = () => {
    subs.splice(0).forEach((f) => f());
    const sc = ctx.settings.scope;
    const w = (col, opts, k) => subs.push(DB.watch(col, opts, (r) => { P[k] = r; sched(); }, () => { P[k] = []; sched(); }));
    if (sc.notice) { w('notices', {}, 'notices'); w('acks', { where: [['uid', '==', ctx.user.uid]] }, 'acks'); }
    if (sc.boards || sc.album) w('boards', { where: [['pub', '==', true]] }, 'boards');
    if (sc.boards) {
      const extra = sc.studentPosts ? [] : [['role', '==', 'teacher']];
      w('posts', { where: [['pubTo', 'array-contains', 'all'], ...extra] }, 'postsA');
      w('posts', { where: [['pubTo', 'array-contains', ck], ...extra] }, 'postsC');
      if (sc.studentComments) { w('comments', { where: [['pubTo', 'array-contains', 'all']] }, 'cmA'); w('comments', { where: [['pubTo', 'array-contains', ck]] }, 'cmC'); }
    }
    if (sc.album) {
      const extra = sc.video ? [] : [['type', '==', 'image']];
      w('media', { where: [['pubTo', 'array-contains', 'all'], ...extra] }, 'mdA');
      w('media', { where: [['pubTo', 'array-contains', ck], ...extra] }, 'mdC');
    }
    if (sc.chat) w(`threads/${ctx.user.uid}/msgs`, {}, 'msgs');
  };
  keep(() => subs.splice(0).forEach((f) => f()));
  let scopeSig = '';
  keep(DB.watchDoc('config/settings', (s) => {
    ctx.settings = mergeSettings(s);
    const ns = JSON.stringify(ctx.settings.scope);
    if (ns !== scopeSig) { scopeSig = ns; resub(); }
    sched();
  }, () => {}));
  keep(() => window.removeEventListener('hashchange', route));
  window.addEventListener('hashchange', route);
  keep((() => { const iv = setInterval(() => view?.update?.(), 60000); return () => clearInterval(iv); })());
  route();
}

const PTABS = [['notice', '알림장'], ['feed', '수업 기록'], ['album', '사진첩'], ['chat', '선생님']];
const scopeKey = { notice: 'notice', feed: 'boards', album: 'album', chat: 'chat' };
function allowedTabs() { return PTABS.filter(([k]) => ctx.settings.scope[scopeKey[k]]); }
function tabs() {
  const cur = curTab(); const now = new Date();
  const newNotice = P.notices.some((n) => n.publishAt <= now && n.needAck && !P.acks.some((a) => a.nid === n.id));
  const t = $('#ptabs'); if (!t) return;
  t.innerHTML = allowedTabs().map(([k, n]) => `<a href="#/p/${k}" class="${k === cur ? 'on' : ''}">${n}${k === 'notice' && newNotice ? '<span class="dotn">새</span>' : ''}</a>`).join('');
}
function curTab() { const h = (location.hash.split('/')[2] || ''); const a = allowedTabs(); return a.some(([k]) => k === h) ? h : (a[0]?.[0] || ''); }
function route() {
  const k = curTab(); tabs();
  const old = $('#pview'); if (!old) return; const el = old.cloneNode(false); old.replaceWith(el);
  view = k ? PVIEWS[k](el) : { update() { el.innerHTML = '<p class="muted pad center">선생님이 아직 보여 줄 내용을 정하지 않았어요.</p>'; } };
  view.update(); window.scrollTo(0, 0);
}

const PVIEWS = {
  notice(el) {
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ack]'); if (!b) return;
      b.disabled = true;
      try { await DB.set(`acks/${b.dataset.ack}_${ctx.user.uid}`, { nid: b.dataset.ack, uid: ctx.user.uid, childNo: ctx.parent.childNo, at: new Date() }); toast('확인했어요'); }
      catch (err) { b.disabled = false; toast('잠시 뒤 다시 눌러 주세요'); }
    });
    return {
      update() {
        const now = new Date();
        const list = P.notices.filter((n) => n.publishAt <= now).sort((a, b) => b.publishAt - a.publishAt);
        if (!list.length) { el.innerHTML = emptyHtml('img/empty-board.png', '아직 알림장이 없어요', '선생님이 알림장을 올리면 여기에 보여요.'); return; }
        el.innerHTML = list.map((n, i) => {
          const acked = P.acks.some((a) => a.nid === n.id);
          return `<article class="card notice ${i === 0 ? 'first' : ''}"><div class="row between"><b class="h">${fmtDay(n.date)}</b>${n.needAck ? (acked ? '<span class="small green b">확인함</span>' : '<span class="small red b">확인 전</span>') : ''}</div>
            <ol class="nitems">${(n.items || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
            ${n.needAck && !acked ? `<button class="btn primary big w100" data-ack="${esc(n.id)}">확인했어요</button>` : ''}</article>`;
        }).join('');
      }
    };
  },
  feed(el) {
    let bf = '';
    el.innerHTML = '<div class="chips pchips" id="fB"></div><div id="fW"></div>';
    el.addEventListener('click', (e) => { const c = e.target.closest('[data-bf]'); if (c) { bf = c.dataset.bf; this_up(); } });
    const posts = () => uniq(P.postsA, P.postsC).filter((p) => P.boards.some((b) => b.id === p.boardId) && (!bf || p.boardId === bf));
    bindWall($('#fW', el), posts, { showVideo: ctx.settings.scope.video, allowDownload: ctx.settings.scope.download });
    const this_up = () => {
      const all = uniq(P.postsA, P.postsC);
      const bs = P.boards.filter((b) => all.some((p) => p.boardId === b.id));
      $('#fB', el).innerHTML = `<button class="chip ${!bf ? 'on' : ''}" data-bf="">전체</button>` + bs.map((b) => `<button class="chip ${bf === b.id ? 'on' : ''}" data-bf="${esc(b.id)}">${esc(b.title)}</button>`).join('');
      const ps = posts();
      const cms = ctx.settings.scope.studentComments ? uniq(P.cmA, P.cmC) : null;
      const bn = (id) => P.boards.find((b) => b.id === id)?.title || '';
      $('#fW', el).innerHTML = ps.length ? wallHtml(ps, { comments: cms, canComment: false, showVideo: ctx.settings.scope.video, allowDownload: ctx.settings.scope.download, boardName: bn })
        : emptyHtml('img/empty-board.png', '아직 볼 수 있는 기록이 없어요', '선생님이 수업 기록을 공개하면 여기에 보여요.');
    };
    return { update: this_up };
  },
  album(el) {
    return albumView(el, () => uniq(P.mdA, P.mdC).filter((m) => P.boards.some((b) => b.id === m.boardId)), { boardsList: () => P.boards, download: ctx.settings.scope.download, showVideo: ctx.settings.scope.video });
  },
  chat(el) {
    let tab = 'chat'; let readMark = '';
    return {
      update() {
        const st = ctx.settings; const open = inHours(new Date(), st); const h = hoursOf(st); const now = new Date();
        const shown = P.msgs.filter((m) => m.kind === tab && (m.from === 'parent' || m.deliverAt <= now)).sort((a, b) => a.deliverAt - b.deliverAt);
        const typing = $('#cmpX', el)?.value || ''; const typingT = $('#cmpT', el)?.value || '';
        el.innerHTML = `<div class="seg wide">${['chat', 'note'].map((k) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${k === 'chat' ? '채팅' : '쪽지'}</button>`).join('')}</div>
          ${open ? `<div class="hoursbar open sm"><b>선생님과 이야기할 수 있는 시간이에요</b><span>평일 ${minToHHMM(h.start)} ~ ${minToHHMM(h.end)}</span></div>`
            : `<div class="hoursbar closed sm"><img src="img/empty-after-hours.png" alt="" class="hbimg"><span><b>지금은 선생님 소통 시간이 아니에요.</b> (평일 ${minToHHMM(h.start)} ~ ${minToHHMM(h.end)})<br>보내는 글은 <b>${fmtWhen(nextOpen(new Date(), st))}</b>에 전해져요.</span></div>`}
          <div class="msgs p" id="msgs">${shown.map((m) => msgHtml(m, 'parent')).join('') || '<p class="muted center small">아직 주고받은 글이 없어요</p>'}</div>
          ${tab === 'chat' && st.vacation ? '<p class="muted pad">방학 중에는 채팅을 닫아 두었어요. 쪽지로 보내 주세요.</p>' : composeHtml(tab, open, st)}`;
        if ($('#cmpX', el) && typing) $('#cmpX', el).value = typing; if ($('#cmpT', el) && typingT) $('#cmpT', el).value = typingT;
        const box = $('#msgs', el); box.scrollTop = box.scrollHeight;
        $$('[data-tab]', el).forEach((b) => b.onclick = () => { tab = b.dataset.tab; this.update(); });
        $$('[data-cancel]', el).forEach((b) => b.onclick = async () => { if (await confirmBox('예약한 글을 취소할까요?', '취소하기')) DB.del(`threads/${ctx.user.uid}/msgs/${b.dataset.cancel}`); });
        const lastT = P.msgs.filter((m) => m.from === 'teacher' && m.deliverAt <= now).sort((a, b) => b.deliverAt - a.deliverAt)[0];
        // 새로 받은 선생님 글이 있을 때만 읽음 표시를 남겨요 (화면이 다시 그려질 때마다 쓰지 않게)
        if (lastT && lastT.id !== readMark) { readMark = lastT.id; DB.set('threads/' + ctx.user.uid, { lastReadP: new Date() }, true).catch(() => {}); }
        bindCompose(el, tab, st, async (payload) => {
          const p = ctx.parent;
          await DB.add(`threads/${ctx.user.uid}/msgs`, { ...payload, from: 'parent', authorUid: ctx.user.uid, createdAt: new Date() });
          await DB.set('threads/' + ctx.user.uid, { parentUid: ctx.user.uid, childNo: p.childNo, label: `${p.childName} ${p.relation}`, lastText: payload.title || payload.text, lastAt: payload.deliverAt, lastFrom: 'parent' }, true);
        });
      }
    };
  }
};
