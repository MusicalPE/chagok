// 차곡! 공용 부품: 기록 카드, 보기 창, 기록 올리기 창
import { esc, fmtDay, ymd, toast, openModal, confirmBox, resizeImage, videoThumb, fmtDur, pubToFor, $, $$ } from './util.js';
import { S, DB, ctx } from './app.js';

// ---------- 기록 카드 ----------
export function mediaThumbHtml(m, i, extraCls = '') {
  const isV = m.type === 'video';
  const img = m.thumb || (isV ? '' : m.url);
  return `<button class="mthumb ${extraCls}" data-act="open-media" data-i="${i}" aria-label="${isV ? '영상 보기' : '사진 크게 보기'}">
    ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="vph"></span>`}
    ${isV ? `<span class="play" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="#fff"><path d="M8 5l12 7-12 7z"/></svg></span>${m.dur ? `<span class="badge dur">${fmtDur(m.dur)}</span>` : ''}` : ''}
  </button>`;
}

export function postCardHtml(p, o) {
  const media = (p.media || []).filter((m) => o.showVideo !== false || m.type !== 'video');
  const cms = o.comments ? o.comments.filter((c) => c.postId === p.id).sort((a, b) => a.createdAt - b.createdAt) : null;
  const mine = o.uid && p.authorUid === o.uid;
  const canEdit = o.isTeacher || (mine && o.canPost);
  let mediaHtml = '';
  if (media.length === 1) mediaHtml = `<div class="pmedia one">${mediaThumbHtml(media[0], 0)}</div>`;
  else if (media.length > 1) {
    mediaHtml = `<div class="pmedia many">${media.slice(0, 4).map((m, i) => mediaThumbHtml(m, i, i === 3 && media.length > 4 ? 'more' : '')).join('')}
      ${media.length > 4 ? `<span class="badge morecount">+${media.length - 4}</span>` : ''}</div>`;
  }
  let host = '';
  if (p.link) { try { host = new URL(p.link).hostname.replace(/^www\./, ''); } catch (e) { host = ''; } }
  return `<article class="card post" data-pid="${esc(p.id)}">
    ${mediaHtml}
    ${p.link ? `<a class="plink" href="${esc(p.link)}" target="_blank" rel="noopener"><span class="muted small">${esc(host || '링크')}</span><span class="plink-t">${esc(p.linkTitle || p.link)}</span></a>` : ''}
    <div class="pbody">
      ${o.isTeacher && p.hidden ? '<span class="chip gray sm">학부모에게 숨김</span>' : ''}
      ${o.isTeacher && p.tags && p.tags.length ? `<span class="chip sm">이름표 ${p.tags.map((n) => esc(n) + '번').join(' · ')}</span>` : ''}
      ${p.text ? `<p class="ptext">${esc(p.text)}</p>` : ''}
      <div class="pmeta"><span class="who ${p.role === 'teacher' ? 'teacher' : ''}">${esc(p.authorName || (p.role === 'teacher' ? '선생님' : '학생'))}</span>
        ${o.boardName ? `<span class="muted">${esc(o.boardName(p.boardId))}</span>` : ''}
        ${canEdit ? `<span class="pacts"><button class="link-btn" data-act="edit-post">고치기</button><button class="link-btn danger" data-act="del-post">지우기</button></span>` : ''}
      </div>
      ${cms ? `<div class="cmts">${cms.map((c) => `<div class="cmt"><b>${esc(c.authorName)}</b> ${esc(c.text)}${(o.isTeacher || (o.uid && c.authorUid === o.uid)) ? ` <button class="link-btn danger xs" data-act="del-cmt" data-cid="${esc(c.id)}" aria-label="댓글 지우기">지우기</button>` : ''}</div>`).join('')}
        ${o.canComment ? `<form class="cform" data-act="cmt"><label class="sr" for="c-${esc(p.id)}">댓글</label><input id="c-${esc(p.id)}" name="t" maxlength="300" placeholder="댓글 쓰기" autocomplete="off"><button class="btn sm primary">보내기</button></form>` : ''}
      </div>` : ''}
    </div>
  </article>`;
}

// 날짜별 벽
// o.addCard: 'all' 이면 날짜마다, 'today' 면 오늘 줄에만 "+" 칸을 붙여 바로 기록을 올리게 합니다.
export function addCardHtml(d) {
  return `<button type="button" class="addpost" data-act="add-post" data-date="${esc(d)}" aria-label="${esc(fmtDay(d))}에 기록 올리기"><span class="plus" aria-hidden="true">+</span><span class="small">기록 올리기</span></button>`;
}
export function wallHtml(posts, o) {
  if (!posts.length && !o.addCard) return '';
  const byDay = {};
  posts.forEach((p) => { (byDay[p.date] = byDay[p.date] || []).push(p); });
  const today = ymd();
  if (o.addCard && !byDay[today]) byDay[today] = [];
  return Object.keys(byDay).sort().reverse().map((d) => `
    <div class="dayhead"><span class="h">${fmtDay(d)}</span></div>
    <div class="wall">${byDay[d].sort((a, b) => b.createdAt - a.createdAt).map((p) => postCardHtml(p, o)).join('')}${o.addCard === 'all' || (o.addCard === 'today' && d === today) ? addCardHtml(d) : ''}</div>`).join('');
}

// 벽의 단추들 연결
export function bindWall(root, getPosts, o) {
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
    const card = b.closest('[data-pid]'); const p = card && getPosts().find((x) => x.id === card.dataset.pid);
    const act = b.dataset.act;
    if (act === 'open-media' && p) {
      const media = (p.media || []).filter((m) => o.showVideo !== false || m.type !== 'video');
      openViewer(media, Number(b.dataset.i), { download: o.allowDownload });
    } else if (act === 'del-post' && p) {
      if (await confirmBox('이 기록을 지울까요? 사진·영상도 함께 지워집니다.', '지우기')) { await deletePost(p); toast('지웠어요'); }
    } else if (act === 'add-post') {
      o.onAdd ? o.onAdd(b.dataset.date) : null;
    } else if (act === 'edit-post' && p) {
      o.onEdit ? o.onEdit(p) : null;
    } else if (act === 'del-cmt') {
      if (await confirmBox('댓글을 지울까요?', '지우기')) await DB.del('comments/' + b.dataset.cid);
    }
  });
  root.addEventListener('submit', async (e) => {
    const f = e.target.closest('form[data-act="cmt"]'); if (!f) return;
    e.preventDefault();
    const t = f.t.value.trim(); if (!t) return;
    const p = getPosts().find((x) => x.id === f.closest('[data-pid]').dataset.pid);
    f.querySelector('button').disabled = true;
    try {
      await DB.add('comments', { postId: p.id, boardId: p.boardId, text: t, authorUid: ctx.user.uid, authorName: o.myName(), role: o.isTeacher ? 'teacher' : 'student', createdAt: new Date(), pubTo: p.pubTo || [] });
      f.t.value = '';
    } catch (err) { console.error(err); toast('댓글을 보내지 못했어요. 선생님이 댓글을 닫았을 수 있어요.'); }
    f.querySelector('button').disabled = false;
  });
}

export async function deletePost(p) {
  for (const m of p.media || []) { await DB.removeFile(m.path); await DB.removeFile(m.thumbPath); }
  const ops = [{ type: 'del', path: 'posts/' + p.id }];
  (p.media || []).forEach((m, i) => ops.push({ type: 'del', path: `media/${p.id}_${i}` }));
  if (ctx.role === 'teacher') {
    const cms = await DB.list('comments', { where: [['boardId', '==', p.boardId], ['postId', '==', p.id]] }).catch(() => []);
    cms.forEach((c) => ops.push({ type: 'del', path: 'comments/' + c.id }));
  }
  await DB.batch(ops);
}

// ---------- 사진·영상 보기 창 ----------
export function openViewer(list, start = 0, { download = false } = {}) {
  let i = start;
  openModal(`<div class="viewer"><div class="vstage"></div>
    <div class="row between vbar"><button class="btn" data-v="prev" aria-label="이전">이전</button><span class="vcount muted"></span>
    <span class="row">${download ? '<a class="btn" data-v="orig" target="_blank" rel="noopener">원본 열기</a>' : ''}<button class="btn" data-v="next" aria-label="다음">다음</button><button class="btn" data-close>닫기</button></span></div></div>`, {
    wide: true,
    onMount: (m) => {
      const show = () => {
        const it = list[i]; const st = m.querySelector('.vstage');
        st.innerHTML = it.type === 'video' ? `<video src="${esc(it.url)}" controls playsinline autoplay></video>` : `<img src="${esc(it.url)}" alt="">`;
        m.querySelector('.vcount').textContent = `${i + 1} / ${list.length}`;
        const o = m.querySelector('[data-v="orig"]'); if (o) o.href = it.url;
        m.querySelector('[data-v="prev"]').disabled = i === 0;
        m.querySelector('[data-v="next"]').disabled = i === list.length - 1;
      };
      m.querySelector('[data-v="prev"]').onclick = () => { if (i > 0) { i--; show(); } };
      m.querySelector('[data-v="next"]').onclick = () => { if (i < list.length - 1) { i++; show(); } };
      show();
    }
  });
}

// ---------- 기록 올리기·고치기 창 ----------
// opt: { board, post(고칠 때), asTeacher, myName, settings, roster }
export function openPostForm(opt) {
  const { board, post, asTeacher, settings } = opt;
  const mine = settings?.rangeMode === 'mine';
  const roster = settings?.roster || [];
  const tags = new Set(post?.tags || []);
  const html = `<h2 class="h">${post ? '기록 고치기' : '기록 올리기'}</h2>
  <form class="stack" id="pf">
    ${asTeacher ? `<label class="fld"><span>날짜</span><input type="date" name="date" value="${esc(post?.date || opt.date || ymd())}" required></label>` : ''}
    <label class="fld"><span>글</span><textarea name="text" rows="3" maxlength="2000" placeholder="오늘 있었던 일을 적어요">${esc(post?.text || '')}</textarea></label>
    <label class="fld"><span>링크 (있으면)</span><input name="link" type="url" placeholder="https://" value="${esc(post?.link || '')}"></label>
    ${post ? '' : `<label class="fld"><span>사진·영상</span><input name="files" type="file" accept="image/*,video/*" multiple></label>
    <p class="muted small">사진은 자동으로 알맞게 줄여서 올려요. 영상은 한 개에 500MB까지 올릴 수 있어요.</p>`}
    ${asTeacher && mine && roster.length ? `<div class="fld"><span>이 기록에 나온 학생 (이름표 붙은 학생의 학부모에게만 보여요)</span><div class="chips" id="tagChips">${roster.map((r) => `<button type="button" class="chip ${tags.has(r.no) ? 'on' : ''}" data-no="${r.no}">${r.no} ${esc(r.name)}</button>`).join('')}</div></div>` : ''}
    ${asTeacher ? `<label class="check"><input type="checkbox" name="hidden" ${post?.hidden ? 'checked' : ''}> 이 기록은 학부모에게 숨기기</label>` : ''}
    <div class="prog" hidden><div class="bar"></div><span class="ptxt muted small"></span></div>
    <div class="row end"><button type="button" class="btn" data-close>취소</button><button class="btn primary" id="pfGo">${post ? '고치기' : '올리기'}</button></div>
  </form>`;
  openModal(html, {
    onMount: (m, close) => {
      $$('#tagChips .chip', m).forEach((c) => c.addEventListener('click', () => {
        const n = Number(c.dataset.no); tags.has(n) ? tags.delete(n) : tags.add(n); c.classList.toggle('on');
      }));
      m.querySelector('#pf').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target; const go = m.querySelector('#pfGo');
        const text = f.text.value.trim(); const link = f.link.value.trim();
        const fileList = f.files ? Array.from(f.files.files || []) : [];
        if (!text && !link && !fileList.length && !post) { toast('글이나 링크, 사진 중 하나는 넣어 주세요'); return; }
        const big = fileList.find((x) => x.type.startsWith('video') && x.size > 500 * 1024 * 1024);
        if (big) { toast('영상이 500MB보다 커요. 조금 줄여서 올려 주세요'); return; }
        go.disabled = true;
        const prog = m.querySelector('.prog'); const bar = prog.querySelector('.bar'); const ptxt = prog.querySelector('.ptxt');
        try {
          if (post) {
            const upd = { text, link, updatedAt: new Date() };
            if (asTeacher) { upd.date = f.date.value; upd.hidden = f.hidden.checked; upd.tags = [...tags]; }
            await DB.update('posts/' + post.id, upd);
            if (asTeacher) await opt.afterTeacherEdit?.(post.id);
          } else {
            prog.hidden = false;
            await createPost({ board, text, link, files: fileList, date: asTeacher ? f.date.value : ymd(), hidden: asTeacher ? f.hidden.checked : false, tags: [...tags], asTeacher, myName: opt.myName, settings,
              onProg: (k, n, r) => { bar.style.width = `${Math.round(((k + r) / Math.max(1, n)) * 100)}%`; ptxt.textContent = n ? `${k + 1} / ${n} 올리는 중` : '저장하는 중'; } });
          }
          close(); toast(post ? '고쳤어요' : '올렸어요');
        } catch (err) {
          console.error(err); go.disabled = false; prog.hidden = true;
          toast('저장하지 못했어요. 인터넷 연결이나 권한을 확인해 주세요.');
        }
      });
    }
  });
}

export async function createPost({ board, text, link, files, date, hidden, tags, asTeacher, myName, settings, onProg }) {
  const pid = DB.newId('posts');
  const media = [];
  const n = files.length;
  for (let k = 0; k < n; k++) {
    const file = files[k];
    if (file.type.startsWith('image')) {
      const big = await resizeImage(file, 2000); const th = await resizeImage(file, 520, 0.8);
      const a = await DB.upload(`media/${board.id}/${pid}/${k}.jpg`, big.blob, (r) => onProg?.(k, n, r * 0.9));
      const t = await DB.upload(`media/${board.id}/${pid}/${k}_t.jpg`, th.blob);
      media.push({ type: 'image', url: a.url, path: a.path, thumb: t.url, thumbPath: t.path, w: big.w, h: big.h, size: big.blob.size + th.blob.size });
    } else if (file.type.startsWith('video')) {
      const vt = await videoThumb(file);
      const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'mp4';
      const a = await DB.upload(`media/${board.id}/${pid}/${k}.${ext}`, file, (r) => onProg?.(k, n, r));
      let t = null; if (vt) t = await DB.upload(`media/${board.id}/${pid}/${k}_t.jpg`, vt.blob);
      media.push({ type: 'video', url: a.url, path: a.path, thumb: t?.url || '', thumbPath: t?.path || '', dur: vt?.duration || 0, size: file.size });
    }
  }
  onProg?.(n, n, 0);
  const post = { boardId: board.id, date, text, link, media, authorUid: ctx.user.uid, authorName: myName(), role: asTeacher ? 'teacher' : 'student', createdAt: new Date(), hidden: !!hidden, tags: tags || [] };
  post.pubTo = asTeacher ? pubToFor(board, post, settings) : (board.pub && settings?.rangeMode !== 'mine' ? ['all'] : []);
  const ops = [{ type: 'set', path: 'posts/' + pid, data: post }];
  media.forEach((m, i) => ops.push({ type: 'set', path: `media/${pid}_${i}`, data: { boardId: board.id, postId: pid, idx: i, type: m.type, url: m.url, thumb: m.thumb, dur: m.dur || 0, date, createdAt: post.createdAt, pubTo: post.pubTo, size: m.size || 0, role: post.role, authorUid: ctx.user.uid } }));
  if (asTeacher) {
    const upd = { lastDate: date > (board.lastDate || '') ? date : (board.lastDate || date) };
    const firstImg = media.find((m) => m.type === 'image' || m.thumb);
    if (firstImg) upd.cover = firstImg.thumb || firstImg.url;
    ops.push({ type: 'update', path: 'boards/' + board.id, data: upd });
  }
  await DB.batch(ops);
  return pid;
}

// 보드 하나의 공개 표 다시 계산 (선생님만)
export async function recomputeBoard(board, settings) {
  const posts = await DB.list('posts', { where: [['boardId', '==', board.id]] });
  const cms = await DB.list('comments', { where: [['boardId', '==', board.id]] });
  const ops = [];
  const same = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
  for (const p of posts) {
    const pt = pubToFor(board, p, settings);
    if (!same(pt, p.pubTo)) ops.push({ type: 'update', path: 'posts/' + p.id, data: { pubTo: pt } });
    (p.media || []).forEach((m, i) => ops.push({ type: 'update', path: `media/${p.id}_${i}`, data: { pubTo: pt } }));
    cms.filter((c) => c.postId === p.id && !same(c.pubTo, pt)).forEach((c) => ops.push({ type: 'update', path: 'comments/' + c.id, data: { pubTo: pt } }));
  }
  if (ops.length) await DB.batch(ops);
}

export function emptyHtml(img, title, body, btn = '') {
  return `<div class="empty card"><img src="${img}" alt="" loading="lazy"><h3 class="h">${esc(title)}</h3><p class="muted pre">${esc(body)}</p>${btn}</div>`;
}
