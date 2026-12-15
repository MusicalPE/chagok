// 차곡! 시험 모드에 처음 들어갈 때 채워 두는 지어낸 자료 (햇살초등학교 5학년 2반)
// 실제 학생·학교 자료가 아니고, 날짜는 오늘을 기준으로 맞춰집니다.
export function mockSeed() {
  const R = 'rooms/demo-room/';
  const now = new Date();
  const day = (n, h = 10, m = 0) => { const d = new Date(now); d.setDate(d.getDate() - n); d.setHours(h, m, 0, 0); return d; };
  const ymdOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const D = (d) => ({ __d: d.toISOString() });
  const data = {};
  const put = (p, o) => { data[p] = o; };

  const names = ['강하윤', '고은우', '김도윤', '김서아', '남지호', '노하린', '문시우', '민예준', '박나은', '박도현', '배수아', '박서준',
    '서윤호', '송지안', '신하람', '안채원', '양우진', '오다인', '유건우', '윤소율', '이주원', '임서진', '장민호', '조아린'];
  const roster = names.map((name, i) => ({ no: i + 1, name }));

  put('rooms/demo-room', { name: '우리 반', kind: 'class', createdAt: D(day(40)) });
  put(R + 'config/settings', {
    className: '햇살초등학교 5학년 2반', year: now.getFullYear(), roster,
    startMin: 510, endMin: 990, weekendScheduleOnly: true, vacation: false,
    scope: { notice: true, boards: true, album: true, chat: true, studentComments: true, studentPosts: false, video: true, download: false },
    rangeMode: 'perBoard'
  });

  const img = (n) => ({ type: 'image', url: `img/demo/${n}.jpg`, path: '', thumb: `img/demo/${n}_t.jpg`, thumbPath: '', w: 1200, h: 900, size: 0 });
  const boards = [
    { id: 'b-jump', title: '줄넘기 — 모둠 합계 도전', subject: '체육', desc: '모둠이 함께 세는 줄넘기, 날마다 조금씩 늘려 가요', start: 21, bg: 'gym', perm: 'comment', cover: 'pe2' },
    { id: 'b-expr', title: '표현활동 — 몸으로 쓰는 이야기', subject: '체육', desc: '몸으로 글자와 감정을 표현해 봐요', start: 14, bg: 'cork', perm: 'view', cover: 'chalk1' },
    { id: 'b-art', title: '우리 동네 그리기', subject: '미술', desc: '크레파스로 그린 우리 동네와 계절', start: 10, bg: 'cork', perm: 'off', cover: 'art1' },
    { id: 'b-bean', title: '강낭콩 자람 관찰', subject: '과학', desc: '교실 창가에서 키우는 강낭콩 관찰 기록', start: 7, bg: 'grid', perm: 'post', cover: 'sci1' }
  ];
  const posts = [
    { b: 'b-jump', n: 21, text: '첫날 모둠 합계 기록! 2단 뛰기는 아직 어렵지만 서로 세어 주는 모습이 멋졌어요.', media: ['pe2'] },
    { b: 'b-jump', n: 3, text: '운동장 수업: 훌라후프 징검다리와 콘 지그재그로 몸풀기를 했어요.', media: ['pe1'] },
    { b: 'b-jump', n: 1, text: '오늘 드디어 모둠 합계 50번 넘었어요. 다음 목표는 60번!', media: [] , tags: [3, 12] },
    { b: 'b-expr', n: 14, text: '오늘의 활동 순서예요. 모둠끼리 몸으로 글자를 만들고 발표했어요.', media: ['chalk1'] },
    { b: 'b-expr', n: 2, text: '수업을 마치고 오늘 느낀 마음을 카드로 골라 보았어요. "뿌듯해요"가 가장 많았어요.', media: ['expr1'] },
    { b: 'b-art', n: 9, text: '우리 동네 그리기 작품 모음입니다.', media: ['art1', 'art2'] },
    { b: 'b-bean', n: 6, text: '강낭콩 싹이 나는 과정을 날짜별로 정리했어요.', media: ['sci1'] },
    { b: 'b-bean', n: 0, text: '오늘 잎이 두 장 더 나왔어요! 물은 하루 한 번만 주기로 했어요.', media: [], student: 21 }
  ];

  boards.forEach((b) => {
    const mine = posts.filter((p) => p.b === b.id);
    const last = Math.min(...mine.map((p) => p.n));
    put(R + 'boards/' + b.id, { title: b.title, subject: b.subject, desc: b.desc, startDate: ymdOf(day(b.start)), createdAt: D(day(b.start, 8)),
      lastDate: ymdOf(day(last)), pub: true, studentPerm: b.perm, bg: b.bg, cover: `img/demo/${b.cover}_t.jpg` });
  });
  posts.forEach((p, i) => {
    const id = 'p' + (i + 1); const at = day(p.n, 11 + (i % 4), 10 * (i % 5));
    const stu = p.student ? roster[p.student - 1] : null;
    const media = p.media.map(img);
    put(R + 'posts/' + id, { boardId: p.b, date: ymdOf(at), text: p.text, link: '', media, authorUid: stu ? 'demo-stu-' + stu.no : 'teacher1',
      authorName: stu ? `${stu.no}번 ${stu.name}` : '선생님', role: stu ? 'student' : 'teacher', createdAt: D(at), hidden: false, tags: p.tags || [], pubTo: ['all'] });
    media.forEach((m, k) => put(R + `media/${id}_${k}`, { boardId: p.b, postId: id, idx: k, type: 'image', url: m.url, thumb: m.thumb, dur: 0, date: ymdOf(at),
      createdAt: D(at), pubTo: ['all'], size: 0, role: stu ? 'student' : 'teacher', authorUid: stu ? 'demo-stu-' + stu.no : 'teacher1' }));
  });
  const cm = (id, pid, b, n, no, text, teacher) => put(R + 'comments/' + id, { postId: pid, boardId: b, text, authorUid: teacher ? 'teacher1' : 'demo-stu-' + no,
    authorName: teacher ? '선생님' : `${no}번 ${names[no - 1]}`, role: teacher ? 'teacher' : 'student', createdAt: D(day(n, 14, 20)), pubTo: ['all'] });
  cm('c1', 'p3', 'b-jump', 1, 5, '우리 모둠이 제일 많이 셌어요!');
  cm('c2', 'p3', 'b-jump', 1, 17, '내일은 2단 뛰기 10번 할 거예요');
  cm('c3', 'p3', 'b-jump', 1, 0, '모두 정말 잘했어요. 내일도 함께 세어 봐요!', true);
  cm('c4', 'p1', 'b-jump', 20, 9, '처음엔 줄에 자꾸 걸렸는데 재밌었어요');

  // 학생 입장 열쇠: 시험 모드 줄의 "학생"을 누르면 강낭콩 보드(올리기 권한)로 들어갑니다.
  put(R + 'keys/b-bean', { key: 'demo-key', expiresAt: D(new Date(now.getTime() + 3650 * 864e5)), type: 'board' });

  // 오늘의 수다
  put(R + 'sudas/s-today', { question: '오늘 줄넘기 수업에서 가장 기억에 남는 순간은?', date: ymdOf(day(0)), boardId: 'b-jump', open: true, showNames: true, createdAt: D(day(0, 9)) });
  const ans = [[3, '50번 넘었을 때 다 같이 소리 지른 순간이요'], [7, '서진이가 2단 뛰기 3번 성공한 거요'], [12, '처음으로 쉬지 않고 30번 넘었어요'],
    [16, '모둠 친구들이 숫자를 크게 세어 줘서 힘이 났어요'], [20, '줄이 꼬였는데 다시 해서 성공했어요'], [22, '내일은 60번 넘고 싶어요'], [9, '박수 받을 때 뿌듯했어요']];
  ans.forEach(([no, text], i) => put(R + `sudas/s-today/answers/demo-stu-${no}`, { text, no, name: names[no - 1], at: D(day(0, 10, 5 + i * 3)) }));
  [[3, 7], [3, 12], [3, 20], [7, 3], [7, 9], [12, 16], [16, 3], [20, 22]].forEach(([to, from]) =>
    put(R + `sudas/s-today/likes/demo-stu-${to}_demo-stu-${from}`, { aid: 'demo-stu-' + to, uid: 'demo-stu-' + from, at: D(day(0, 10, 40)) }));
  put(R + 'sudas/s-old', { question: '몸으로 글자를 만들 때 어려웠던 점은?', date: ymdOf(day(14)), boardId: 'b-expr', open: false, showNames: true, createdAt: D(day(14, 9)) });
  [[2, '친구들이랑 모양 맞추기가 어려웠어요'], [11, 'ㅎ은 동그라미 만들기가 제일 힘들었어요'], [18, '누워서 하니까 웃음이 나서 힘들었어요']].forEach(([no, text], i) =>
    put(R + `sudas/s-old/answers/demo-stu-${no}`, { text, no, name: names[no - 1], at: D(day(14, 10, i * 4)) }));

  // 알림장
  put(R + 'notices/n1', { date: ymdOf(day(0)), items: ['내일 체육 수업 — 운동화와 물병 챙기기', '강낭콩 관찰 기록장 가져오기', '가정통신문(현장체험학습 동의서) 금요일까지 제출'],
    needAck: true, ackCount: 1, publishAt: D(new Date(now.getTime() - 3600e3)), createdAt: D(new Date(now.getTime() - 3700e3)), updatedAt: D(new Date(now.getTime() - 3700e3)) });
  put(R + 'notices/n2', { date: ymdOf(day(1)), items: ['수학 익힘책 54~55쪽', '독서 기록 한 줄 쓰기'], needAck: false, publishAt: D(day(1, 15)), createdAt: D(day(1, 14)), updatedAt: D(day(1, 14)) });
  put(R + 'acks/n1_parent1', { nid: 'n1', uid: 'parent1', childNo: 3, at: D(day(0, 18)) });

  // 학부모
  put(R + 'parents/parent1', { email: 'parent1@example.com', displayName: '김도윤 어머니', childNo: 3, childName: '김도윤', relation: '어머니', status: 'approved', createdAt: D(day(30)), approvedAt: D(day(30, 12)) });
  put(R + 'parents/parent2', { email: 'parent2@example.com', displayName: '박서준 아버지', childNo: 12, childName: '박서준', relation: '아버지', status: 'pending', createdAt: D(day(1, 20)) });

  // 쪽지·채팅
  const msg = (id, from, kind, text, d, title = '') => put(R + `threads/parent1/msgs/${id}`, { kind, text, title, deliverAt: D(d), from, authorUid: from === 'teacher' ? 'teacher1' : 'parent1', createdAt: D(d) });
  msg('m1', 'parent', 'chat', '선생님, 도윤이가 요즘 줄넘기 이야기를 집에서 자주 해요. 감사합니다.', day(1, 16, 10));
  msg('m2', 'teacher', 'chat', '도윤이가 모둠에서 숫자를 제일 크게 세어 줘요. 집에서도 칭찬 많이 해 주세요.', day(1, 16, 25));
  msg('m3', 'parent', 'note', '내일 병원 진료가 있어 1교시 뒤에 등교합니다.', day(0, 8, 40), '늦은 등교 알림');
  put(R + 'threads/parent1', { parentUid: 'parent1', childNo: 3, label: '김도윤 어머니', lastText: '늦은 등교 알림', lastAt: D(day(0, 8, 40)), lastFrom: 'parent', lastReadP: D(day(0, 8, 41)) });
  return data;
}
