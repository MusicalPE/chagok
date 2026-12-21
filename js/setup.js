// 설치 도우미: 다른 선생님이 자기 파이어베이스를 만들어 차곡!에 연결합니다.
// 사진·영상과 기록은 모두 그 선생님 계정의 파이어베이스에 저장됩니다.
import { $, esc, toast } from './util.js';
import { FIRESTORE_RULES, STORAGE_RULES } from './rules-template.js';

const KEYS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];

// 파이어베이스 콘솔에서 복사한 firebaseConfig 글에서 값만 뽑아요.
export function parseConfig(text) {
  const out = {};
  for (const k of KEYS) {
    const m = String(text || '').match(new RegExp(k + '\\s*["\']?\\s*:\\s*["\']([^"\']+)["\']'));
    if (m) out[k] = m[1].trim();
  }
  if (!out.apiKey || !out.projectId || !out.appId) return null;
  return out;
}

export function rulesFor(email) {
  const e = String(email || '').trim().toLowerCase().replace(/'/g, '');
  return { fs: FIRESTORE_RULES.replaceAll('__EMAIL__', e), st: STORAGE_RULES.replaceAll('__EMAIL__', e) };
}

const base = () => location.origin + location.pathname;

function step(n, title, body) {
  return `<section class="card setup-step"><h2><span class="setup-no">${n}</span>${title}</h2>${body}</section>`;
}

export function startSetup() {
  document.body.className = 'setup-body';
  const host = location.host || 'musicalpe.github.io';
  $('#app').innerHTML = `<main class="setup">
    <header class="setup-head">
      <img src="img/logo-wide.png" alt="차곡!" class="setup-logo">
      <h1>우리 반 차곡! 만들기</h1>
      <p class="muted">선생님 구글 계정에 파이어베이스를 하나 만들어 연결해요. 우리 반 사진·영상·기록은 모두 선생님 계정에만 저장되고, 만든 사람을 포함해 다른 누구도 볼 수 없어요.</p>
      <p class="muted small">처음 한 번만 하면 돼요. 20~30분쯤 걸려요. 컴퓨터에서 하는 것을 추천해요.</p>
    </header>

    ${step(1, '파이어베이스 프로젝트 만들기', `
      <ol>
        <li><a href="https://console.firebase.google.com/" target="_blank" rel="noopener">파이어베이스 콘솔</a>에 선생님 구글 계정으로 들어가 <b>프로젝트 만들기</b>를 눌러요.</li>
        <li>이름은 자유롭게 적어요 (예: chagok-haessal). 구글 애널리틱스는 꺼도 돼요.</li>
        <li>프로젝트가 열리면 가운데의 <b>웹(&lt;/&gt;) 아이콘</b>을 눌러 앱을 추가해요. 닉네임은 "차곡"처럼 아무거나 적고, 호스팅 설정은 체크하지 않아요.</li>
        <li>화면에 나오는 <code>firebaseConfig = { ... }</code> 부분을 통째로 복사해서 아래 칸에 붙여 넣어요.</li>
      </ol>
      <textarea id="cfgText" rows="7" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;...&quot;,&#10;  authDomain: &quot;...&quot;,&#10;  projectId: &quot;...&quot;,&#10;  ...&#10;};"></textarea>
      <p id="cfgMsg" class="muted small">붙여 넣으면 바로 확인해요.</p>`)}

    ${step(2, '로그인 방법 켜기 (Authentication)', `
      <ol>
        <li>왼쪽 메뉴 <b>빌드 → Authentication → 시작하기</b>를 눌러요.</li>
        <li><b>로그인 방법</b> 탭에서 <b>Google</b>을 켜요 (선생님·학부모용). 지원 이메일은 선생님 메일을 고르면 돼요.</li>
        <li>같은 탭에서 <b>익명</b>도 켜요 (학생이 QR로 들어올 때 써요).</li>
        <li><b>설정 → 승인된 도메인 → 도메인 추가</b>에 아래 주소를 넣어요.</li>
      </ol>
      <div class="setup-copy"><code id="domainTxt">${esc(host)}</code><button class="btn sm" data-copy="domainTxt">복사</button></div>`)}

    ${step(3, '기록 저장소 만들기 (Firestore)', `
      <ol>
        <li><b>빌드 → Firestore Database → 데이터베이스 만들기</b>를 눌러요.</li>
        <li>위치는 <b>asia-northeast3 (서울)</b>, 모드는 <b>프로덕션 모드</b>로 만들어요.</li>
        <li>선생님이 로그인할 구글 이메일을 아래에 적으면 규칙이 만들어져요.</li>
      </ol>
      <label class="setup-email">선생님 구글 이메일 <input id="emailIn" type="email" placeholder="teacher@gmail.com" autocomplete="email"></label>
      <p class="muted small">이 이메일로 로그인한 사람만 선생님 화면에 들어갈 수 있어요. 학부모·학생은 선생님이 승인하거나 QR을 열어 줄 때만 들어와요.</p>
      <ol start="4"><li><b>규칙</b> 탭의 내용을 모두 지우고 아래 규칙을 붙여 넣은 뒤 <b>게시</b>를 눌러요.</li></ol>
      <div class="setup-rules"><textarea id="fsRules" rows="6" readonly placeholder="위에 이메일을 적으면 여기에 규칙이 나와요."></textarea><button class="btn sm" data-copy="fsRules">규칙 복사</button></div>`)}

    ${step(4, '사진·영상 저장소 만들기 (Storage)', `
      <ol>
        <li><b>빌드 → Storage → 시작하기</b>를 눌러요. 요금제를 <b>Blaze(종량제)</b>로 바꾸라는 안내가 나오면 카드를 등록해 바꿔요.</li>
        <li>바꿀 때 <b>예산 알림</b>을 꼭 걸어 두세요 (예: 월 1,000원). 무료 사용량(저장 5GB) 안에서는 돈이 나가지 않고, 넘을 것 같으면 메일이 와요.</li>
        <li>위치는 <b>무료</b> 표시가 있는 미국 지역(us-east1 등)을 고르고, <b>프로덕션 모드</b>로 만들어요.</li>
        <li><b>규칙</b> 탭에 아래 규칙을 붙여 넣고 <b>게시</b>해요. "교차 서비스 규칙" 권한을 묻는 창이 뜨면 <b>권한 연결</b>을 눌러요.</li>
      </ol>
      <div class="setup-rules"><textarea id="stRules" rows="6" readonly placeholder="3단계에서 이메일을 적으면 여기에 규칙이 나와요."></textarea><button class="btn sm" data-copy="stRules">규칙 복사</button></div>`)}

    ${step(5, '연결하고 로그인해 보기', `
      <p>아래 단추를 누르면 이 기기가 선생님 파이어베이스에 연결되고 첫 화면으로 가요. 거기서 <b>구글 계정으로 시작하기</b>를 눌러 3단계에 적은 이메일로 로그인하면 선생님 화면이 열려요.</p>
      <button class="btn primary big" id="goBtn" disabled>연결하고 시작하기</button>
      <div id="doneBox" hidden>
        <p class="note">우리 반 차곡! 주소예요. 즐겨찾기 해 두거나, 열어서 홈 화면에 추가해 두세요. 학부모·학생 QR은 선생님 화면의 설정과 각 수업 보드에서 만들 수 있어요.</p>
        <div class="setup-copy"><code id="myUrl"></code><button class="btn sm" data-copy="myUrl">복사</button></div>
      </div>`)}

    <p class="muted small setup-foot">막히는 곳이 있으면 화면을 찍어 만든 사람(음악적체육인)에게 알려 주세요.<br><a href="${base()}">처음 화면으로</a> · <a href="${base()}?mock=1&as=teacher">체험판 둘러보기</a></p>
  </main>`;

  let cfg = null;
  const refresh = () => {
    cfg = parseConfig($('#cfgText').value);
    const msg = $('#cfgMsg');
    if (!$('#cfgText').value.trim()) { msg.textContent = '붙여 넣으면 바로 확인해요.'; msg.className = 'muted small'; }
    else if (cfg) { msg.textContent = `확인했어요: 프로젝트 ${cfg.projectId}`; msg.className = 'small ok-msg'; }
    else { msg.textContent = 'apiKey, projectId, appId가 모두 들어 있는지 확인해 주세요.'; msg.className = 'small err-msg'; }
    const email = $('#emailIn').value.trim();
    const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (okEmail) { const r = rulesFor(email); $('#fsRules').value = r.fs; $('#stRules').value = r.st; }
    else { $('#fsRules').value = ''; $('#stRules').value = ''; }
    $('#goBtn').disabled = !(cfg && okEmail);
    if (cfg) { $('#myUrl').textContent = base() + '?c=' + window.chagokEncode(cfg); $('#doneBox').hidden = false; }
    else $('#doneBox').hidden = true;
  };
  $('#cfgText').addEventListener('input', refresh);
  $('#emailIn').addEventListener('input', refresh);
  $('#app').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    const el = $('#' + b.dataset.copy); const t = el.value !== undefined ? el.value : el.textContent;
    if (!t) { toast('먼저 위 칸을 채워 주세요'); return; }
    try { await navigator.clipboard.writeText(t); toast('복사했어요'); } catch (x) { if (el.select) el.select(); toast('길게 눌러 복사해 주세요'); }
  });
  $('#goBtn').onclick = () => {
    if (!cfg) return;
    const c = window.chagokEncode(cfg);
    try { localStorage.setItem('chagok-conn', c); localStorage.setItem('chagok-setup-email', $('#emailIn').value.trim()); } catch (x) { /**/ }
    location.href = base() + '?c=' + c;
  };
}
