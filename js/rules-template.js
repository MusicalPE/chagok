// 설치 도우미가 선생님 이메일을 넣어 보여 주는 파이어베이스 규칙입니다.
export const FIRESTORE_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null; }
    function isTeacher() {
      return signedIn() && request.auth.token.email == '__EMAIL__' && request.auth.token.email_verified == true;
    }
    function isGoogle() { return signedIn() && request.auth.token.firebase.sign_in_provider == 'google.com'; }

    match /admin/{doc} {
      allow read, write: if isTeacher();
    }

    match /rooms/{rid} {
      allow get: if signedIn();
      allow list, write: if isTeacher();

      function st() { return get(/databases/$(database)/documents/rooms/$(rid)/config/settings).data; }
      function scope(k) { return st().scope[k] == true; }
      function parentPath() { return /databases/$(database)/documents/rooms/$(rid)/parents/$(request.auth.uid); }
      function par() { return get(parentPath()).data; }
      function isParent() { return isGoogle() && exists(parentPath()) && par().status == 'approved'; }
      function ckey() { return 'c' + string(par().childNo); }
      function seen(d) { return 'all' in d.pubTo || ckey() in d.pubTo; }

      function memPath() { return /databases/$(database)/documents/rooms/$(rid)/members/$(request.auth.uid); }
      function mem() { return get(memPath()).data; }
      function keyDoc(tid) { return get(/databases/$(database)/documents/rooms/$(rid)/keys/$(tid)).data; }
      function memberOk() {
        return signedIn() && exists(memPath()) && keyDoc(mem().tid).key == mem().key && keyDoc(mem().tid).expiresAt > request.time;
      }
      function perm() { return get(/databases/$(database)/documents/rooms/$(rid)/boards/$(mem().tid)).data.studentPerm; }
      function canSee() { return perm() in ['view', 'comment', 'post']; }
      function expectedPubTo() {
        let b = get(/databases/$(database)/documents/rooms/$(rid)/boards/$(mem().tid)).data;
        return (b.pub == true && st().rangeMode != 'mine') ? ['all'] : [];
      }
      function inHours() {
        let s = st();
        let t = request.time + duration.value(9, 'h');
        let m = t.hours() * 60 + t.minutes();
        return m >= s.startMin && m < s.endMin && (t.dayOfWeek() <= 5 || s.weekendScheduleOnly == false);
      }
      function okDeliver(d) {
        return d.deliverAt < request.time + duration.value(15, 'd')
          && (d.deliverAt > request.time + duration.value(1, 'm') || (inHours() && d.deliverAt > request.time - duration.value(5, 'm')))
          && (d.kind == 'note' || st().vacation != true)
          && d.text is string && d.text.size() <= 2000;
      }

      match /config/{doc} {
        allow read: if isTeacher() || isParent() || memberOk();
        allow write: if isTeacher();
      }

      match /keys/{tid} {
        allow read, write: if isTeacher();
      }

      match /members/{uid} {
        allow get: if isTeacher() || (signedIn() && request.auth.uid == uid);
        allow list: if isTeacher() || (memberOk() && resource.data.tid == mem().tid);
        allow create, update: if isTeacher() || (
          signedIn() && request.auth.uid == uid
          && request.auth.token.firebase.sign_in_provider == 'anonymous'
          && request.resource.data.keys().hasOnly(['target', 'tid', 'key', 'no', 'name', 'at'])
          && request.resource.data.key == keyDoc(request.resource.data.tid).key
          && keyDoc(request.resource.data.tid).expiresAt > request.time);
        allow delete: if isTeacher() || (signedIn() && request.auth.uid == uid);
      }

      match /boards/{bid} {
        allow get: if isTeacher() || (isParent() && resource.data.pub == true) || (memberOk() && mem().tid == bid);
        allow list: if isTeacher() || (isParent() && resource.data.pub == true);
        allow write: if isTeacher();
      }

      match /posts/{pid} {
        allow read: if isTeacher()
          || (isParent() && scope('boards') && seen(resource.data) && (resource.data.role == 'teacher' || scope('studentPosts')))
          || (memberOk() && resource.data.boardId == mem().tid && canSee());
        allow create: if isTeacher() || (
          memberOk() && perm() == 'post'
          && request.resource.data.boardId == mem().tid
          && request.resource.data.role == 'student'
          && request.resource.data.authorUid == request.auth.uid
          && request.resource.data.hidden == false
          && request.resource.data.tags.size() == 0
          && request.resource.data.pubTo == expectedPubTo());
        allow update: if isTeacher() || (
          memberOk() && perm() == 'post' && resource.data.authorUid == request.auth.uid
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['text', 'link', 'updatedAt']));
        allow delete: if isTeacher() || (memberOk() && perm() == 'post' && resource.data.authorUid == request.auth.uid);
      }

      match /media/{mid} {
        allow read: if isTeacher()
          || (isParent() && scope('album') && seen(resource.data) && (resource.data.type == 'image' || scope('video')));
        allow create: if isTeacher() || (
          memberOk() && perm() == 'post'
          && request.resource.data.boardId == mem().tid
          && request.resource.data.role == 'student'
          && request.resource.data.authorUid == request.auth.uid
          && request.resource.data.pubTo == expectedPubTo());
        allow update: if isTeacher();
        allow delete: if isTeacher() || (memberOk() && resource.data.authorUid == request.auth.uid);
      }

      match /comments/{cid} {
        allow read: if isTeacher()
          || (isParent() && scope('boards') && scope('studentComments') && seen(resource.data))
          || (memberOk() && resource.data.boardId == mem().tid && canSee());
        allow create: if isTeacher() || (
          memberOk() && perm() in ['comment', 'post']
          && request.resource.data.boardId == mem().tid
          && request.resource.data.role == 'student'
          && request.resource.data.authorUid == request.auth.uid
          && request.resource.data.text.size() <= 300
          && get(/databases/$(database)/documents/rooms/$(rid)/posts/$(request.resource.data.postId)).data.boardId == mem().tid
          && request.resource.data.pubTo == get(/databases/$(database)/documents/rooms/$(rid)/posts/$(request.resource.data.postId)).data.pubTo);
        allow update: if isTeacher();
        allow delete: if isTeacher() || (signedIn() && resource.data.authorUid == request.auth.uid);
      }

      match /sudas/{sid} {
        allow get: if isTeacher() || (memberOk() && mem().tid == sid);
        allow list, write: if isTeacher();
        match /answers/{uid} {
          allow read: if isTeacher() || (memberOk() && mem().tid == sid);
          allow create, update: if isTeacher() || (
            memberOk() && mem().tid == sid && request.auth.uid == uid
            && get(/databases/$(database)/documents/rooms/$(rid)/sudas/$(sid)).data.open == true
            && request.resource.data.no == mem().no
            && request.resource.data.text is string && request.resource.data.text.size() <= 500);
          allow delete: if isTeacher();
        }
        match /likes/{lid} {
          allow read: if isTeacher() || (memberOk() && mem().tid == sid);
          allow create: if memberOk() && mem().tid == sid
            && request.resource.data.uid == request.auth.uid
            && lid == request.resource.data.aid + '_' + request.auth.uid;
          allow delete: if isTeacher() || (memberOk() && resource.data.uid == request.auth.uid);
        }
      }

      match /notices/{nid} {
        allow read: if isTeacher() || (isParent() && scope('notice'));
        allow write: if isTeacher();
      }

      match /acks/{aid} {
        allow read: if isTeacher() || (isParent() && resource.data.uid == request.auth.uid);
        allow create: if isParent()
          && request.resource.data.uid == request.auth.uid
          && aid == request.resource.data.nid + '_' + request.auth.uid
          && request.resource.data.childNo == par().childNo;
        allow delete: if isTeacher();
      }

      match /parents/{uid} {
        allow get: if isTeacher() || (signedIn() && request.auth.uid == uid);
        allow list: if isTeacher();
        allow create: if isGoogle() && request.auth.uid == uid
          && request.resource.data.status == 'pending'
          && request.resource.data.email == request.auth.token.email.lower()
          && request.resource.data.keys().hasOnly(['email', 'displayName', 'childNo', 'childName', 'relation', 'status', 'createdAt']);
        allow update: if isTeacher();
        allow delete: if isTeacher() || (signedIn() && request.auth.uid == uid && resource.data.status != 'approved');
      }

      match /threads/{puid} {
        allow read: if isTeacher() || (isParent() && request.auth.uid == puid && scope('chat'));
        allow create, update: if isTeacher() || (
          isParent() && request.auth.uid == puid && scope('chat')
          && request.resource.data.diff(resource == null ? {} : resource.data).affectedKeys()
               .hasOnly(['parentUid', 'childNo', 'label', 'lastText', 'lastAt', 'lastFrom', 'lastReadP']));
        allow delete: if isTeacher();
        match /msgs/{mid} {
          allow read: if isTeacher() || (isParent() && request.auth.uid == puid && scope('chat'));
          allow create: if (isTeacher() && request.resource.data.from == 'teacher' && okDeliver(request.resource.data))
            || (isParent() && request.auth.uid == puid && scope('chat')
                && request.resource.data.from == 'parent'
                && request.resource.data.authorUid == request.auth.uid
                && okDeliver(request.resource.data));
          allow delete: if isTeacher()
            || (isParent() && request.auth.uid == puid && resource.data.authorUid == request.auth.uid && resource.data.deliverAt > request.time);
        }
      }
    }
  }
}
`;

export const STORAGE_RULES = `rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    function isTeacher() {
      return request.auth != null && request.auth.token.email == '__EMAIL__' && request.auth.token.email_verified == true;
    }
    function studentCanPost(rid, bid) {
      let m = firestore.get(/databases/(default)/documents/rooms/$(rid)/members/$(request.auth.uid)).data;
      let k = firestore.get(/databases/(default)/documents/rooms/$(rid)/keys/$(bid)).data;
      let b = firestore.get(/databases/(default)/documents/rooms/$(rid)/boards/$(bid)).data;
      return m.tid == bid && m.key == k.key && k.expiresAt > request.time && b.studentPerm == 'post';
    }
    function mediaType() {
      return request.resource.contentType.matches('image/.*') || request.resource.contentType.matches('video/.*');
    }

    match /rooms/{rid}/media/{bid}/{pid}/{file} {
      allow read: if request.auth != null;
      allow create: if request.resource.size < 500 * 1024 * 1024 && mediaType()
        && (isTeacher() || (request.auth != null && studentCanPost(rid, bid)));
      allow delete: if isTeacher()
        || (request.auth != null && firestore.get(/databases/(default)/documents/rooms/$(rid)/posts/$(pid)).data.authorUid == request.auth.uid);
    }

    match /rooms/{rid}/bg/{bid}/{file} {
      allow read: if request.auth != null;
      allow create: if isTeacher() && request.resource.size < 20 * 1024 * 1024 && request.resource.contentType.matches('image/.*');
      allow delete: if isTeacher();
    }
  }
}
`;
