// 차곡! 설치용 서비스 워커 — 앱 화면 파일만 저장해 두고, 기록은 늘 인터넷에서 새로 받아요.
const CACHE = 'chagok-1.2.6';
const SHELL = ['./', 'index.html', 'config.js', 'conn.js', 'css/style.css', 'js/app.js', 'js/util.js', 'js/components.js', 'js/teacher.js', 'js/parent.js', 'js/student.js', 'js/store-firebase.js', 'js/setup.js', 'js/rules-template.js',
  'img/logo-wide.png', 'img/logo-vertical.png', 'img/icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 휴대폰 브라우저가 예전 파일을 붙잡고 있지 않게, 늘 서버에 새 판이 있는지 확인해요.
  const req = e.request.mode === 'navigate' ? e.request : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
