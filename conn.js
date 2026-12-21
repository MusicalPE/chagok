// 차곡! 연결 정보 — 다른 선생님 반의 링크(?c=...)로 들어오면 그 선생님의 파이어베이스로 연결합니다.
// 한 번 들어오면 이 기기에 기억해 두어서, 홈 화면 앱으로 열어도 같은 반으로 갑니다.
(function () {
  var C = window.CHAGOK_CONFIG;
  var q = new URLSearchParams(location.search);
  function b64e(s) { return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64d(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return atob(s); }
  window.chagokEncode = function (f) {
    var o = { k: f.apiKey, p: f.projectId, a: f.appId };
    if (f.authDomain && f.authDomain !== f.projectId + '.firebaseapp.com') o.d = f.authDomain;
    if (f.storageBucket && f.storageBucket !== f.projectId + '.firebasestorage.app') o.b = f.storageBucket;
    return b64e(JSON.stringify(o));
  };
  window.chagokDecode = function (s) {
    try {
      var j = JSON.parse(b64d(s));
      if (!j.k || !j.p || !j.a) return null;
      return {
        apiKey: j.k, projectId: j.p, appId: j.a,
        authDomain: j.d || j.p + '.firebaseapp.com',
        storageBucket: j.b || j.p + '.firebasestorage.app',
        messagingSenderId: String(j.a).split(':')[1] || ''
      };
    } catch (e) { return null; }
  };
  C.conn = '';
  if (q.has('mock')) return;
  var c = q.get('c'), fb = null;
  if (c) { fb = window.chagokDecode(c); if (fb) { try { localStorage.setItem('chagok-conn', c); } catch (e) { /**/ } } }
  if (!fb) {
    var s = null; try { s = localStorage.getItem('chagok-conn'); } catch (e) { /**/ }
    if (s) { fb = window.chagokDecode(s); if (fb) c = s; }
  }
  if (fb && fb.projectId !== C.firebase.projectId) { C.firebase = fb; C.conn = c; }
})();
