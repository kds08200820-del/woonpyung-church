/* qt-school.js — 강의실 'QT 학교' (2026-12-27 담임목사 요청)
 *  · classroom.js 가 주소 #qt… 를 이 파일에 넘긴다: WPCQtSchool.render(rest, ctx) · 첫 화면 칸: mount(slot, ctx)
 *  · 교육관리(js/affairs.js)가 기수 운영 화면을 연다: WPCQtSchool.run(기수 id, ctx) · 목회행정 대시보드(js/edu-admin.js)가 신청자 표를 연다: people(기수 id, ctx)
 *  · 서버: supabase/20261227_1000_qt_school.sql · 20261227_1800_qt_book.sql(교재 신청 · 개강일) · 20261227_2000_qt_fee.sql(수강료 · 입금 확인) · 20261228_0900_qt_pace.sql(다짐 시간 · 주차별 열림) · 20261228_1030_qt_textbook.sql(교재 수령하기 · 교재는 화면에서만) 의 rpc qts_*  — 실행 전이거나 신청 받는 기수가 없으면 첫 화면에 아무것도 보이지 않는다
 *  · 흐름: 교육 개설 → 공지 → 신청 받기 → 허락 → 교재 수령하기(누르면 교재를 화면으로 본다) → 개강일부터 수강(영상 → 퀴즈 · 주차별 과제) → 수료증
 *    강의가 열리는 때는 반마다 고른다(run.start_by): 시작일에 함께 · 교재 수령하기를 누르면(시작일 전이면 시작일에) · 누른 뒤 주일에. 열리는 날은 서버가 셈해 mine.from 으로 준다
 *    강의는 한 주에 일곱 편씩 열린다: 열리는 날이 되고 앞 주 과제를 냈을 때(2026-12-28 담임목사 요청). 그 주 안에서는 순서 없이 본다. 판단은 서버가 하고(mine.weeks) 화면은 따른다
 *    #qt          과정 — 수강신청 · 4주 28편 차례 · 과제 · 자료 · 수료증
 *                 신청하는 동안에는 홍보 영상도 다시 볼 수 있다(PROMOS — 눌러야 재생된다. 첫 화면 팝업 js/promo-video.js 와 같은 파일, 팝업의 '보지 않기'와 상관없다)
 *    #qt/<편>     강의 — 영상을 끝까지 보면 퀴즈가 열린다. 맞히면 그 편을 마친다. 관리자는 공개 전에도 영상과 퀴즈를 본다
 *                 끝까지 보면 퀴즈가 나오고 NEXT_SEC 초 뒤 다음 편으로 이어진다(2026-12-27 담임목사 요청). 못 푼 퀴즈는 '퀴즈 남음'으로 남아 나중에 푼다
 *    #qt/task/<주> 과제 내기 — 인쇄한 교재의 QR(k-logos.com/qt/1~4 → qt/<주>/index.html)이 여기로 온다. 기수는 그 사람의 지금 기수
 *    k-logos.com/qt/apply/ 는 2027년 요람에 인쇄한 수강신청 QR 주소 — #qt 로 온다. 신청을 받지 않는 때에도 안내가 나와야 한다
 *    #qt/book     교재 보기 — 수령하기를 누른 수강생과 관리자. 내려받기는 없다(과제지만 내려받는다)
 *    #qt/sample   1강 미리 보기 — 신청하지 않아도, 로그인하지 않아도 누구나(2026-12-28 담임목사 요청). 진도와 퀴즈는 없다. 영상은 공개 파일 video/qt-lesson-01.mp4 이고 서버의 1편(비공개)과 따로다: 1편을 다시 만들면 이 파일도 바꾼다
 *    #qt/preview  교재 미리보기(로그인 없이) — images/qt/book-01~12.webp. 교재 전체 PDF 는 공개 저장소에 두지 않는다
 *    #qt/manage   관리자 — 영상 · 퀴즈 · 자료 올리기와 공개(기수가 달라도 같이 쓴다)
 *  · 올리는 파일 이름: qt-01.mp4 · qt-01.json(제목 · 소개 · 퀴즈) · PDF 자료. 여러 개를 한꺼번에 고를 수 있다
 *  · 영상 · 자료는 지키는 폴더(resources)에 두고, 수강을 허락받은 사람만 6시간짜리 서명 주소로 연다(js/upload.js signUrls)
 *  · 과제 파일은 Supabase 비공개 버킷 qts_tasks — 본인과 관리자만
 */
console.log('[qt-school.js] v20270103qt16');

(function () {
  var TOTAL = 28, WEEK = 7, WEEKS = 4, MAX_MB = 100, TASK_MB = 15, BOOK_PAGES = 12, NEXT_SEC = 20;      // NEXT_SEC: 강의가 끝나고 다음 강의가 이어질 때까지(초)
  var PROMOS = [      // 홍보 영상. end: 이날부터 보이지 않는다(영상에 신청 마감일이 나온다)
    { title: 'QT 학교 홍보 영상', video: 'video/qt-school-promo.mp4?v=20261227b', poster: 'images/promo/qt-school.jpg?v=20261227a', end: '2027-01-10' },
    { title: 'QT 학교 홍보 영상 2탄', video: 'video/qt-school-promo2.mp4?v=20270103a', poster: 'images/promo/qt-school2.jpg?v=20270103a', end: '2027-01-10' }
  ];
  var SAMPLE = { title: '귀납적이란 무슨 뜻인가', text: '비가 왔다는 것을 어떻게 알았을까요? 귀납적이라는 말의 뜻과 관찰, 해석, 적용 세 걸음을 배웁니다.', video: 'video/qt-lesson-01.mp4?v=20261228a', poster: 'images/qt/lesson-01.webp?v=20261228a' };
  var X = null;      // classroom.js 가 넘기는 것: { root, api, rpc, esc, sess, openLogin, notReady, rerender }
  var ST = null;     // rpc qts_state 결과
  var SEQ = 0;       // 화면이 바뀐 뒤 늦게 온 응답을 버린다
  var VID = null;    // 영상 칸 하나를 편마다 다시 쓴다 — 아이폰은 한 번 눌러 재생한 칸이라야 다음 편도 소리와 함께 저절로 재생된다
  var AUTO = 0;      // 이어서 저절로 재생할 편
  var SENT = false;  // 방금 신청했으면 안내 창을 한 번 띄운다

  function esc(s) { return X.esc(s); }
  function weekOf(no) { return Math.floor((no - 1) / WEEK) + 1; }
  function $(s) { return X.root.querySelector(s); }
  function each(s, f) { Array.prototype.forEach.call(X.root.querySelectorAll(s), f); }
  function setHTML(h) { X.root.innerHTML = '<div class="cr-wrap">' + h + '</div>'; }
  function card(h) { setHTML('<div class="cr-card">' + h + '</div>'); }
  function call(name, args) {      // { ok:false, error } 도 오류로 다룬다
    return X.rpc(name, args).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || '처리하지 못했습니다.'); return r; });
  }
  function why(e) {
    var m = (e && e.message) || '';
    return !m || /^[{<]|HTTP|fetch|abort/i.test(m) ? '연결이 고르지 않습니다. 잠시 뒤 다시 해 주십시오.' : m;
  }
  function load() { return call('qts_state').then(function (r) { ST = r; return r; }); }
  function fileUrl(key) {
    var u = String(window.R2_UPLOAD_URL || '').replace(/\/$/, '') + '/f/' + key.split('/').map(encodeURIComponent).join('/');
    return window.ChurchUpload.signUrls([u]).then(function (m) {
      if (!m[u] || m[u] === u) throw new Error('파일을 열지 못했습니다. 잠시 뒤 다시 해 주십시오.');
      return m[u];
    });
  }
  // 과제 파일(비공개 버킷)
  function storage(method, path, body, type) {
    var h = auth();
    if (type) h['Content-Type'] = type;
    return fetch(SB() + '/storage/v1/object/' + path, { method: method, headers: h, body: body }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error('파일을 처리하지 못했습니다. 잠시 뒤 다시 해 주십시오.'); return d; });
    });
  }
  function SB() { return String(window.SUPABASE_URL || '').replace(/\/$/, ''); }
  function auth() {
    var t = '';
    try { var o = JSON.parse(localStorage.getItem('sb-' + new URL(SB()).hostname.split('.')[0] + '-auth-token')); o = (o && o.currentSession) || o; t = o.access_token; } catch (e) { }
    return { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + t };
  }
  function taskUrl(path) {      // 한 시간짜리 서명 주소 — 본인과 관리자에게만 나온다
    return storage('POST', 'sign/qts_tasks/' + path.split('/').map(encodeURIComponent).join('/'), JSON.stringify({ expiresIn: 3600 }), 'application/json').then(function (d) {
      if (!d.signedURL) throw new Error('파일을 열지 못했습니다.');
      return String(window.SUPABASE_URL).replace(/\/$/, '') + '/storage/v1' + d.signedURL;
    });
  }
  function openTaskFile(path) {      // 새 창은 누른 순간에 먼저 연다(막히지 않게)
    var w = window.open('', '_blank');
    return taskUrl(path).then(function (u) {
      if (w) w.location.href = u; else location.href = u;
    }).catch(function (e) { if (w) w.close(); throw e; });
  }
  function taskFilesHTML(files) {
    return (files || []).map(function (f) {
      return /\.pdf$/i.test(f.path) ? '<button type="button" class="cr-line cr-sm" data-tf="' + esc(f.path) + '">' + esc(f.name) + '</button>'
        : '<button type="button" class="qts-photo" data-tf="' + esc(f.path) + '" title="크게 보기"><img data-ts="' + esc(f.path) + '" alt="' + esc(f.name) + '"></button>';
    }).join(' ');
  }
  function bindTaskFiles(msg) {
    each('[data-tf]', function (b) { b.onclick = function () { openTaskFile(b.getAttribute('data-tf')).catch(function (e) { msg.textContent = why(e); }); }; });
  }
  function showPhotos(root) {      // 사진은 눌러 열지 않아도 바로 보인다(브라우저가 못 그리는 형식이면 이름이 남는다)
    Array.prototype.forEach.call(root.querySelectorAll('img[data-ts]'), function (im) {
      var p = im.getAttribute('data-ts');
      im.removeAttribute('data-ts');
      taskUrl(p).then(function (u) { im.src = u; }).catch(function () { });
    });
  }
  function kd(d) { var m = String(d || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? +m[2] + '월 ' + +m[3] + '일' : ''; }
  function runName(r) { return (r.title || 'QT 학교') + (r.cohort ? ' ' + r.cohort : ''); }
  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }
  function day(t) { return kd(new Date(t).toLocaleDateString('sv')); }
  function taskOf(w) { return ST.tasks.filter(function (t) { return t.week === w; })[0]; }
  function tasksIn() { return ST.tasks.filter(function (t) { return !t.returned; }).length; }
  function open_() { return ST.lessons.filter(function (l) { return l.published; }); }
  function passed() { return open_().filter(function (l) { return l.passed; }).length; }
  function before() { return !!ST.run && ST.started === false; }      // 허락은 받았어도 개강 전(교육관리의 시작일 전)
  function waitGot() { return !!ST.mine && ST.mine.need && !ST.mine.got; }                       // 교재 수령하기를 눌러야 강의가 열리는데 아직이다
  function openDay() { return kd(ST.mine ? ST.mine.from : ST.run.from); }
  function books() { return ST.files.filter(function (f) { return !f.week && /^qts_books\//.test(f.key || '') && (f.published || ST.admin); }); }
  function weekOn(w) { return ST.mine && ST.mine.weeks ? ST.mine.weeks[w - 1].open : !before(); }      // 이 사람에게 그 주가 열렸는가
  function nowWeek() { var w = 0; while (w < WEEKS && weekOn(w + 1)) w++; return w; }                    // 지금 몇 주까지 열렸는가
  function weekNote(w) {      // 아직 열리지 않은 주가 언제 열리는지
    if (!ST.mine || !ST.mine.weeks || weekOn(w)) return '';
    if (waitGot()) return w === 1 ? '교재 수령하기를 누르면 열립니다' : (w - 1) + '주 과제를 내면 그다음 주에 열립니다';
    var d = ST.mine.weeks[w - 1].day, later = d > new Date().toLocaleDateString('sv'), miss = 0;
    for (var i = 1; i < w; i++) if (!taskOf(i)) miss++;
    return (miss ? (miss === 1 && !taskOf(w - 1) ? (w - 1) + '주' : '앞 주') + ' 과제를 내면 ' : '') + (later ? kd(d) + '에 ' : '') + '열립니다';
  }
  function nextNo() { var l = open_().filter(function (x) { return !x.passed && weekOn(weekOf(x.no)); })[0]; return l ? l.no : null; }
  function bar(n) {
    var p = Math.round(n / TOTAL * 100);
    return '<div class="cr-bar" role="progressbar" aria-label="QT 학교 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '"><i style="width:' + p + '%"></i></div>';
  }

  /* ═════════════ 강의실 첫 화면의 칸 ═════════════ */
  function mount(slot, ctx) {
    X = ctx;
    if (!slot) return Promise.resolve('');
    return load().then(function () {
      if (!document.body.contains(slot) || (!ST.run && !ST.admin)) return '';
      var n = passed(), label = !X.sess ? '수강신청하기' : ST.cert ? '수료증 보기' : ST.status === 'active' ? (ST.mine && !ST.mine.got ? '교재 수령하기' : before() ? '들어가기' : '이어서 배우기') : ST.status ? '신청 상태 보기' : ST.run ? '수강신청하기' : '들어가기';
      slot.innerHTML = '<article class="cr-course qts-home"><p class="cr-c-part">4주 과정 · 28편</p><h2>' + esc(ST.run ? runName(ST.run) : 'QT 학교') + '</h2>' +
        '<p class="cr-c-sub">' + (!ST.run ? '신청 받는 기수가 없어 관리자에게만 보입니다' : ST.run.applying ? '수강신청 받는 중' + (ST.run.apply_to ? ' · ' + kd(ST.run.apply_to) + '까지' : '') + (ST.run.fee ? ' · ' + won(ST.run.fee) + '(교재 포함)' : '') : '') + (before() && !waitGot() && openDay() ? (ST.run.applying ? ' · ' : '') + openDay() + (ST.mine && ST.mine.need ? '에 강의가 열립니다' : ' 개강') : '') + '</p>' +
        '<div class="cr-c-prog">' + (ST.status === 'active' ? '<div class="cr-c-stat"><span>마친 강의</span><b>' + n + '/' + TOTAL + '</b></div>' + bar(n) : '') +
        '<a class="cr-btn" href="#qt">' + label + '</a>' + (openFirst() ? '' : '<a class="cr-line qts-try" href="#qt/sample">1강 미리 보기</a>') + '</div></article>';
      slot.hidden = false;
      return ST.cert ? '수료' : ST.status === 'active' ? '수강 중 ' + n + '/' + TOTAL : ST.status ? '신청했습니다' : ST.run && ST.run.applying ? '수강신청 받는 중' : '';      // 강의 목록 줄에 적을 글
    }).catch(function () { return ''; });
  }

  /* ═════════════ 화면 고르기 ═════════════ */
  function render(rest, ctx) {
    X = ctx;
    if (VIEW) { VIEW.destroy(); VIEW = null; }
    var seq = ++SEQ, p = (rest && rest[0]) || '';
    if (p === 'preview') return renderPreview();
    if (p === 'sample') return renderSample();
    var tw = p === 'task' && +rest[1] >= 1 && +rest[1] <= WEEKS ? +rest[1] : 0;
    if (!X.sess && tw) {
      card('<h2>QT 학교 ' + tw + '주 과제</h2><p>로그인하면 과제를 올릴 수 있습니다.</p><div class="cr-acts"><button type="button" class="cr-btn" data-login>로그인</button><a class="cr-line" href="#">강의실 첫 화면</a></div>');
      $('[data-login]').onclick = X.openLogin;
      return;
    }
    if (!ST) setHTML('<p class="qt-loading">불러오는 중…</p>');
    load().then(function () {
      if (seq !== SEQ) return;
      if (tw) return ST.status === 'active' && (weekOn(tw) || taskOf(tw)) ? renderTask(tw) : noTask(tw);
      if (!ST.run && !ST.admin) {
        card('<h2>QT 학교</h2><p>지금은 수강신청을 받지 않습니다. 신청이 열리면 이 화면에서 바로 신청할 수 있습니다.' + (X.sess ? '' : ' 수강 중이면 로그인해 주십시오.') + '</p><div class="cr-acts">' + (X.sess ? '' : '<button type="button" class="cr-btn" data-login>로그인</button>') + '<a class="cr-line" href="#qt/sample">1강 미리 보기</a><a class="cr-line" href="#">강의실 첫 화면</a></div>');
        if (!X.sess) $('[data-login]').onclick = X.openLogin;
        return;
      }
      if (p === 'manage' && ST.admin) return renderManage();
      if (p === 'book' && books().length) return renderBook(books()[0]);
      var l = /^\d+$/.test(p) && ST.lessons.filter(function (x) { return x.no === +p; })[0];
      if (l && (ST.admin || (ST.can && weekOn(weekOf(l.no))))) return renderLesson(l);
      renderCourse();
    }).catch(function (e) {
      if (seq !== SEQ) return;
      card('<h2>QT 학교</h2><p>' + esc(X.notReady(e) ? '아직 준비하고 있습니다.' : why(e)) + '</p><div class="cr-acts"><a class="cr-line" href="#">강의실 첫 화면</a></div>');
    });
  }

  /* ═════════════ 과정 ═════════════ */
  function howTo() { return (ST.run.fee && !ST.paid ? '입금이 확인되면 수강이 허락됩니다. ' : '') + '허락되고 교재를 받으면 이 화면에서 교재 수령하기를 눌러 주십시오.' +
    (ST.run.start_by === 'sunday' ? ' 돌아오는 주일부터' : ST.run.start_by === 'receipt' ? (before() ? ' ' + kd(ST.run.from) + ' 개강일부터' : ' 바로') : before() ? ' ' + kd(ST.run.from) + ' 개강일부터' : '') + ' 강의를 볼 수 있습니다.'; }
  // 교재 표지와 미리보기 — 신청하기 전에 보는 소개
  function coverHTML() {
    return '<a class="qts-cover" href="#qt/preview"><img src="images/qt/cover.webp?v=20261227" width="480" height="679" alt="QT 학교 교재 표지"><span>교재 미리보기</span></a>';
  }
  // 수강료와 입금 계좌. 계좌는 로그인한 사람에게만 서버가 준다(입금이 확인되면 오지 않는다)
  function payHTML() {
    if (!ST.run.fee) return '';
    var a = ST.pay;
    return '<dl class="qts-pay"><dt>수강료</dt><dd><b>' + won(ST.run.fee) + '</b> (교재 포함)</dd>' + (ST.paid ? '<dt>입금</dt><dd>' + day(ST.paid) + '에 확인했습니다.</dd>'
      : '<dt>입금 계좌</dt><dd>' + (!X.sess ? '로그인하면 볼 수 있습니다.' : a ? '<b>' + esc((a.bank ? a.bank + ' ' : '') + a.account) + '</b>' + (a.holder ? ' (예금주 ' + esc(a.holder) + ')' : '') + ' <button type="button" class="cr-line cr-sm" data-copy>계좌번호 복사</button><small>신청하는 분의 이름으로 보내 주십시오.</small>' : '교회에 문의해 주십시오.') + '</dd>') + '</dl>';
  }
  // 토스 앱의 송금 화면 — 은행 · 계좌 · 금액이 채워져 열린다(js/forms.js 와 같은 주소). 앱이 있는 휴대폰에서만 보인다
  function tossHTML(cls) {
    var a = ST.pay, no = a ? String(a.account || '').replace(/\D/g, '') : '';
    if (!ST.run.fee || ST.paid || !a || !a.bank || !no || !window.matchMedia('(pointer: coarse)').matches) return '';
    return '<a class="' + cls + '" data-toss href="supertoss://send?bank=' + encodeURIComponent(a.bank) + '&amp;accountNo=' + no + '&amp;amount=' + ST.run.fee + '">토스로 ' + won(ST.run.fee) + ' 보내기</a>';
  }
  function bindToss() {      // 토스가 없으면 아무 일도 일어나지 않으므로, 화면이 그대로면 다른 방법을 알려 준다
    each('[data-toss]', function (a) {
      a.addEventListener('click', function () {
        setTimeout(function () {
          var m = a.parentNode.parentNode.querySelector('.qts-msg');
          if (!document.hidden && m) m.textContent = '토스가 열리지 않으면 계좌번호를 복사해 쓰시는 은행 앱에서 보내 주십시오.';
        }, 2000);
      });
    });
  }
  function bindCopy() {
    each('[data-copy]', function (cp) {
      cp.onclick = function () {
        var no = ST.pay.account;
        Promise.resolve().then(function () { return navigator.clipboard.writeText(no); }).then(function () { cp.textContent = '복사했습니다'; }, function () { prompt('계좌번호를 길게 눌러 복사해 주십시오.', no); });
      };
    });
  }
  function sentDialog() {      // 신청하기를 누른 바로 뒤에 한 번
    var d = document.createElement('dialog'), a = ST.pay, pay = ST.run.fee && !ST.paid;
    if (!d.showModal) return;
    d.className = 'qts-sent'; d.setAttribute('aria-labelledby', 'qtsSentT');
    d.innerHTML = '<h2 id="qtsSentT">수강신청이 되었습니다</h2><p>' + esc(runName(ST.run)) + ' 신청을 받았습니다. ' + (pay ? '이제 수강료 ' + won(ST.run.fee) + '을 보내 주십시오. ' : '') + howTo() + '</p>' +
      (pay && a ? '<p class="qts-acct"><b>' + esc((a.bank ? a.bank + ' ' : '') + a.account) + '</b>' + (a.holder ? '<br>예금주 ' + esc(a.holder) : '') + '<br><small>신청하는 분의 이름으로 보내 주십시오.</small></p>' : '') +
      '<div class="cr-acts">' + tossHTML('cr-btn') + (pay && a ? '<button type="button" class="cr-line" data-copy>계좌번호 복사</button>' : '') + '<button type="button" class="cr-line" data-close>닫기</button></div><p class="qts-msg" role="status"></p>';
    ($('.qts-intro') || document.body).appendChild(d);
    d.querySelector('[data-close]').onclick = function () { d.close(); };
    d.addEventListener('close', function () { d.remove(); });
    bindToss(); bindCopy();
    d.showModal();
  }
  // 교재(2026-12-28 담임목사 "교재 수령하기") — 책이나 과제지를 받은 분이 누른다. 누르면 교재를 화면으로 보고(내려받기 없음) 강의가 열린다
  function bookHTML() {
    var m = ST.mine;
    if (ST.status !== 'active' || !m) return '';
    var sun = ST.run.start_by === 'sunday' ? ' 주일' : '', h;
    if (!m.got) {
      var today = new Date().toLocaleDateString('sv') >= m.from;
      h = '<p>교재를 받으셨으면 눌러 주십시오. 교재를 이 화면에서도 볼 수 있' + (m.need ? '고, 강의가 ' + (today ? '바로' : kd(m.from) + sun + '에') + ' 열립니다.' : '습니다.') + '</p><div class="cr-acts"><button type="button" class="cr-btn" data-got>교재 수령하기</button></div>';
    } else {
      h = '<p>' + day(m.got) + '에 수령했습니다.' + (before() ? ' ' + kd(m.from) + sun + '에 강의가 열립니다.' : '') + '</p>' +
        (books().length ? '<div class="cr-acts"><a class="cr-btn" href="#qt/book">교재 보기</a></div>' : '<p>화면으로 보는 교재는 올라오는 대로 여기에 나옵니다.</p>');
    }
    return '<div class="cr-card qts-apply"><h2>교재</h2>' + h + '<p class="qts-msg" data-got-msg role="status"></p></div>';
  }
  /* 교재 보기(#qt/book) — 비공개 보관함에서 본인 권한으로 읽어 한 쪽씩 그린다. 내려받는 주소는 만들지 않는다. 보던 쪽을 이 기기가 기억한다 */
  var VIEW = null;
  function renderBook(f) {
    var KEY = 'qts_book_at', last = 1;
    try { last = +localStorage.getItem(KEY) || 1; } catch (e) { }
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#qt">‹ QT 학교</a></div><header class="cr-l-head"><h2>교재</h2></header><div class="qts-book"></div>');
    var slot = $('.qts-book'), seq = SEQ, css = document.getElementById('yvCss'), wait = Promise.resolve();
    if (!css) wait = new Promise(function (ok) {
      css = document.createElement('link'); css.id = 'yvCss'; css.rel = 'stylesheet'; css.href = 'css/meeting-docs.css?v=20261228yv2'; css.onload = css.onerror = ok; document.head.appendChild(css);
    });
    wait.then(function () {
      if (window.WPCYoram) return;
      return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'js/yoram-view.js?v=20261228yv2'; s.onload = ok; s.onerror = function () { s.remove(); no(new Error('교재를 펴지 못했습니다. 인터넷 연결을 확인해 주십시오.')); }; document.body.appendChild(s); });
    }).then(function () {
      if (seq !== SEQ || !slot.isConnected) return;
      VIEW = window.WPCYoram.mount(slot, { url: SB() + '/storage/v1/object/authenticated/' + f.key, headers: auth(), title: '교재', what: '교재를', at: last, guard: true,
        onPage: function (n) { try { localStorage.setItem(KEY, n); } catch (e) { } } });
    }).catch(function (e) { if (seq === SEQ) slot.textContent = why(e); });
  }
  // 나의 다짐 — 날마다 큐티할 시간을 스스로 정한다. 구속력은 없고 본인만 본다(서버도 관리자에게 주지 않는다)
  function clock(t) {
    var h = +t.slice(0, 2), m = +t.slice(3);
    return (h < 6 ? '새벽' : h < 12 ? '아침' : h < 18 ? '낮' : h < 21 ? '저녁' : '밤') + ' ' + (h % 12 || 12) + '시' + (m ? ' ' + m + '분' : '');
  }
  function pledgeHTML() {
    var m = ST.mine;
    if (ST.status !== 'active' || !m || !m.weeks || ST.cert) return '';
    var o = '', last = '';
    for (var i = 8; i < 48; i++) {      // 새벽 4시부터 밤 11시 30분까지 30분마다
      var t = (i < 20 ? '0' : '') + (i >> 1) + ':' + (i % 2 ? '30' : '00'), g = clock(t).split(' ')[0];
      if (g !== last) { o += (last ? '</optgroup>' : '') + '<optgroup label="' + g + '">'; last = g; }
      o += '<option value="' + t + '"' + (t === m.pledge ? ' selected' : '') + '>' + clock(t) + '</option>';
    }
    return '<div class="cr-card qts-apply"><h2>나의 다짐</h2>' + (m.pledge ? '<div data-pl-now><p class="qts-pledge">나는 날마다 <b>' + clock(m.pledge) + '</b>에 큐티하겠습니다.</p><div class="cr-acts"><button type="button" class="cr-line cr-sm" data-pl-edit>시간 바꾸기</button></div></div>' : '') +
      '<div data-pl-form' + (m.pledge ? ' hidden' : '') + '><p>날마다 언제 큐티할지 스스로 정해 보십시오. 나와의 다짐이라 수강이나 수료와는 상관없고, 나에게만 보입니다.</p>' +
      '<label class="qts-field">나는 날마다<select data-pl><option value="">시간 고르기</option>' + o + '</optgroup></select></label><div class="cr-acts" style="margin-top:14px"><button type="button" class="cr-btn" data-pl-save>이 시간에 하겠습니다</button></div></div>' +
      '<p class="qts-msg" data-pl-msg role="status"></p></div>';
  }
  function bindPledge() {
    var ed = $('[data-pl-edit]'), sv = $('[data-pl-save]'), msg = $('[data-pl-msg]');
    if (ed) ed.onclick = function () { $('[data-pl-now]').hidden = true; $('[data-pl-form]').hidden = false; $('[data-pl]').focus(); };
    if (sv) sv.onclick = function () {
      var t = $('[data-pl]').value;
      if (!t) { msg.textContent = '시간을 골라 주십시오.'; return; }
      sv.disabled = true;
      call('qts_pledge', { p_edu: ST.run.id, p_time: t }).then(function () { X.rerender(); }, function (e) { sv.disabled = false; msg.textContent = why(e); });
    };
  }
  function period() {      // 머리에 적는 기간. 주일마다 여는 반은 사람마다 다르다
    if (ST.run.start_by !== 'sunday') return ST.run.from && kd(ST.run.from) + (ST.run.to ? ' ~ ' + kd(ST.run.to) : ' 시작');
    return ST.mine && ST.mine.got ? kd(ST.mine.from) + ' ~ ' + kd(ST.mine.to) + ' · 보충 ' + kd(ST.mine.until) + '까지' : '교재를 받은 뒤 주일부터 4주';
  }
  function applyHTML() {
    if (ST.status === 'active' || !ST.run) return '';
    if (ST.status === 'stopped') return '<div class="cr-card qts-apply"><h2>지금은 수강할 수 없습니다</h2><p>교회에 문의해 주십시오.</p></div>';
    var sent = ST.status === 'pending';
    return '<div class="cr-card qts-apply qts-intro">' + (sent ? '<p class="qts-ok" role="status"><b>수강신청이 되었습니다</b>' + (ST.run.fee ? (ST.paid ? '입금도 확인했습니다. 수강 허락을 기다려 주십시오.' : '아래 계좌로 수강료를 보내 주십시오.') : '수강 허락을 기다려 주십시오.') + '</p>' : '') +
      coverHTML() + '<div><h2>' + (sent ? (ST.run.fee && !ST.paid ? '수강료 보내기' : '신청 상태') : '수강신청') + '</h2>' + payHTML() +
      '<p>' + howTo() + (!sent && ST.run.apply_to ? ' ' + kd(ST.run.apply_to) + '까지 신청할 수 있습니다.' : '') + '</p>' +
      (sent ? (tossHTML('cr-btn') ? '<div class="cr-acts">' + tossHTML('cr-btn') + '</div>' : '') : '<div class="cr-acts">' + (X.sess ? '<button type="button" class="cr-btn" data-apply>신청하기</button>' : '<button type="button" class="cr-btn" data-login>로그인하고 신청하기</button>') + '</div>') +
      '<p class="qts-msg" role="status"></p></div></div>';
  }
  function promoHTML() {      // 신청하는 화면에만 — 누르기 전에는 영상을 내려받지 않는다
    var today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    if (!ST.run || !ST.run.applying || ST.status === 'active' || ST.status === 'stopped') return '';
    var list = PROMOS.map(function (p, i) { return p.end && today >= p.end ? '' : '<button type="button" class="qts-promo" data-promo="' + i + '" aria-label="' + esc(p.title) + ' 보기"><img src="' + p.poster + '" width="720" height="1280" alt=""><span>영상 보기</span></button>'; }).join('');
    return list && '<div class="cr-card qts-apply"><h2>홍보 영상</h2><div class="qts-promos">' + list + '</div></div>';
  }
  function bindPromos() {
    each('[data-promo]', function (b) {
      b.onclick = function () {
        var p = PROMOS[+b.getAttribute('data-promo')], v = document.createElement('video');
        v.className = 'qts-promo'; v.controls = true; v.poster = p.poster; v.src = p.video;
        v.setAttribute('playsinline', ''); v.setAttribute('aria-label', p.title);
        v.addEventListener('play', function () { each('.qts-promos video', function (o) { if (o !== v) o.pause(); }); });      // 한 번에 하나만 소리가 난다
        b.replaceWith(v); v.focus();
        var pr = v.play(); if (pr && pr.catch) pr.catch(function () { });      // 막히면 재생 단추가 그대로 보인다
      };
    });
  }
  /* 1강 미리 보기 — 누구나. 1편이 정식으로 열린 수강생에게는 칸을 보이지 않는다 */
  function openFirst() { return ST.status === 'active' && ST.can && weekOn(1) && open_().some(function (l) { return l.no === 1; }); }
  function sampleHTML() {
    return openFirst() ? '' : '<div class="cr-card qts-apply"><h2>1강 미리 보기</h2><a class="qts-sample" href="#qt/sample"><img src="' + SAMPLE.poster + '" width="960" height="540" alt="1강 ' + esc(SAMPLE.title) + '"><span class="cr-btn">영상 보기</span></a></div>';
  }
  function renderSample() {
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#qt">‹ QT 학교</a></div><article class="cr-lesson"><header class="cr-l-head"><p class="cr-l-eye">1강 미리 보기</p><h2>' + esc(SAMPLE.title) + '</h2><p class="cr-l-meta">' + esc(SAMPLE.text) + '</p></header>' +
      '<video class="qts-video" controls playsinline controlslist="nodownload" preload="metadata" poster="' + SAMPLE.poster + '" src="' + SAMPLE.video + '" aria-label="1강 ' + esc(SAMPLE.title) + '"></video><p class="qts-msg" role="status"></p>' +
      '<div class="cr-l-foot"><a class="cr-btn" href="#qt">QT 학교로 가기</a></div></article>');
    $('.qts-video').onerror = function () { $('.qts-msg').textContent = '영상을 불러오지 못했습니다. 화면을 새로 고쳐 주십시오.'; };
  }
  function renderPreview() {
    var h = '';
    for (var i = 1; i <= BOOK_PAGES; i++) h += '<img src="images/qt/book-' + (i < 10 ? '0' : '') + i + '.webp?v=20261227c" width="827" height="1174" alt="교재 미리보기 ' + i + '쪽"' + (i > 2 ? ' loading="lazy"' : '') + '>';
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#qt">‹ QT 학교</a></div><header class="cr-l-head"><h2>교재 미리보기</h2><p class="cr-l-meta">교재의 앞부분과 과제 하루치입니다.</p></header>' +
      '<div class="qts-pages">' + h + '</div><div class="cr-l-foot"><a class="cr-btn" href="#qt">QT 학교로 가기</a></div>');
  }
  function progHTML(n, nx) {
    if (ST.cert) return '<div class="cr-card qts-apply"><h2>수료했습니다</h2><p>' + esc(ST.cert.no) + ' · ' + kd(ST.cert.on) + '</p><div class="cr-acts"><a class="cr-btn" href="edu-print.html?done=' + ST.cert.id + '" target="_blank" rel="noopener">수료증 보기</a></div></div>';
    return '<div class="qts-prog"><div class="cr-c-stat"><span>마친 강의</span><b>' + n + '/' + TOTAL + '</b></div>' + bar(n) +
      '<div class="cr-c-stat" style="margin-top:12px"><span>낸 과제</span><b>' + tasksIn() + '/' + WEEKS + '</b></div>' +
      (ST.ready ? '<p class="cr-note">모든 과정을 마쳤습니다. 교회에서 수료증을 발급하면 여기와 자료실의 나의 문서에서 볼 수 있습니다.</p>'
        : waitGot() ? '<p class="cr-note">교재 수령하기를 누르면 강의가 ' + (new Date().toLocaleDateString('sv') >= ST.mine.from ? '' : openDay() + '에 ') + '열립니다.</p>'
        : before() ? '<p class="cr-note">' + openDay() + (ST.mine && ST.mine.need ? '에 강의가 열립니다.</p>' : '에 개강합니다. 그날부터 강의를 볼 수 있습니다.</p>')
        : nx ? '<a class="cr-btn" href="#qt/' + nx + '">' + nx + '편 보기</a>' : weekDone()) + '</div>';
  }
  function weekDone() {      // 열린 강의를 다 마쳤을 때 할 일
    var w = nowWeek(), t = w && taskOf(w), n = w && w < WEEKS ? weekNote(w + 1) : '';
    if (!w) return '';
    return '<p class="cr-note">' + w + '주까지 열린 강의를 모두 마쳤습니다.' + (n ? ' ' + (w + 1) + '주는 ' + n + '.' : '') + '</p>' + (!t || t.returned ? '<a class="cr-btn" href="#qt/task/' + w + '">' + w + '주 과제 올리기</a>' : '');
  }
  function weekTaskHTML(w) {
    var t = taskOf(w);
    if (!t && !weekOn(w)) return '<li class="is-off"><div><span class="n">과제</span><span class="t"><b>' + w + '주 과제</b></span><span class="s">강의가 열린 뒤</span></div></li>';
    return '<li class="' + (t && !t.returned ? 'is-done' : '') + '"><a href="#qt/task/' + w + '"><span class="n">과제</span><span class="t"><b>' + w + '주 과제</b></span><span class="s">' +
      (!t ? '내기' : t.returned ? '다시 내기' : '✓ 냄') + '</span></a></li>';
  }
  function renderCourse() {
    var by = {}, n = passed(), nx = nextNo(), html = '';
    ST.lessons.forEach(function (l) { by[l.no] = l; });
    for (var w = 1; w <= 4; w++) {
      var note = ST.status === 'active' ? weekNote(w) : '', see = ST.admin || (ST.can && weekOn(w));
      html += '<section class="qts-week"><h3>' + w + '주' + (note ? ' <small>' + note + '</small>' : '') + '</h3><ol>';
      for (var no = (w - 1) * WEEK + 1; no <= w * WEEK; no++) {
        var l = by[no], on = l && l.published;
        var tag = !on ? '준비 중' : l.passed ? '✓ 마침' : l.watched ? '퀴즈 남음' : '';
        var body = '<span class="n">' + no + '</span><span class="t"><b>' + esc(on ? l.title : no + '편') + '</b>' + (on && l.summary ? '<small>' + esc(l.summary) + '</small>' : '') + '</span><span class="s">' + tag + '</span>';
        html += '<li class="' + (!on || note ? 'is-off' : l.passed ? 'is-done' : '') + '">' + (on && see ? '<a href="#qt/' + no + '">' + body + '</a>' : '<div>' + body + '</div>') + '</li>';
      }
      if (ST.status === 'active') html += weekTaskHTML(w);
      html += '</ol></section>';
    }
    var files = ST.files.filter(function (f) { return f.published && (f.week || ST.status !== 'active'); });      // 수강생의 교재는 위 교재 칸에서
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#">‹ 강의실</a>' + (ST.admin ? '<a class="cr-line cr-sm" href="#qt/manage">관리</a>' : '') + '</div>' +
      '<header class="cr-l-head"><p class="cr-l-eye">4주 과정 · 28편</p><h2>' + esc(ST.run ? runName(ST.run) : 'QT 학교') + '</h2>' +
      (ST.run && (period() || ST.run.teacher) ? '<p class="cr-l-meta">' + esc([period(), ST.run.teacher].filter(Boolean).join(' · ')) + '</p>' : '') + '</header>' + applyHTML() + bookHTML() + sampleHTML() + promoHTML() + pledgeHTML() +
      (ST.status === 'active' ? progHTML(n, nx) : '') + html +
      (files.length ? '<section class="qts-week"><h3>자료</h3><ol>' + files.map(function (f) {
        return '<li><div><span class="t"><b>' + esc(f.title) + '</b></span>' + (!f.week ? (books().length ? '<a class="cr-line cr-sm" href="#qt/book">보기</a>' : '') : f.key ? '<button type="button" class="cr-line cr-sm" data-file="' + f.id + '">내려받기</button>' : '') + '</div></li>';
      }).join('') + '</ol><p class="qts-msg" data-file-msg role="status"></p></section>' : ''));
    function ask(sel, fn, msg) {
      var b = $(sel);
      if (b) b.onclick = function () {
        b.disabled = true;
        call(fn, { p_edu: ST.run.id }).then(function () { if (fn === 'qts_apply') SENT = true; X.rerender(); }, function (e) { b.disabled = false; $(msg).textContent = why(e); });
      };
    }
    bindPromos();
    if ($('[data-login]')) $('[data-login]').onclick = X.openLogin;
    bindCopy(); bindToss(); bindPledge();
    ask('[data-apply]', 'qts_apply', '.qts-msg');
    ask('[data-got]', 'qts_got', '[data-got-msg]');
    each('[data-file]', function (btn) {
      btn.onclick = function () {
        var f = ST.files.filter(function (x) { return String(x.id) === btn.getAttribute('data-file'); })[0];
        btn.disabled = true;
        var msg = $('[data-file-msg]');
        load().then(function () { return fileUrl(f.key); })
          .then(function (u) { location.href = u + '&dl=' + encodeURIComponent(f.name); }, function (e) { msg.textContent = why(e); })
          .then(function () { btn.disabled = false; });
      };
    });
    if (SENT) { SENT = false; if (ST.status === 'pending') sentDialog(); }
  }

  /* ═════════════ 강의(한 편) ═════════════ */
  function previewing(l) { return ST.status !== 'active' || !l.published || !weekOn(weekOf(l.no)); }      // 관리자 미리 보기
  function renderLesson(l) {
    var pv = previewing(l), on = pv ? ST.lessons.filter(function (x) { return x.key; }) : open_().filter(function (x) { return weekOn(weekOf(x.no)); }), i = on.indexOf(l), prev = on[i - 1], next = i >= 0 ? on[i + 1] : null;
    var auto = AUTO === l.no;
    AUTO = 0;
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#qt">‹ QT 학교</a></div>' +
      '<article class="cr-lesson"><header class="cr-l-head"><p class="cr-l-eye">' + weekOf(l.no) + '주 · ' + l.no + '편</p><h2>' + esc(l.title) + '</h2>' +
      (l.summary ? '<p class="cr-l-meta">' + esc(l.summary) + '</p>' : '') + '</header>' +
      '<div data-video></div><p class="qts-msg" data-v role="status"></p><div class="qts-next" hidden></div>' +
      '<section class="qts-quiz" aria-live="polite"></section>' +
      '<div class="cr-l-foot">' + (prev ? '<a class="cr-line" href="#qt/' + prev.no + '">‹ ' + prev.no + '편</a>' : '<span></span>') +
      (next ? '<a class="cr-line" href="#qt/' + next.no + '">' + next.no + '편 ›</a>' : '') + '</div></article>');
    playVideo(l, auto);
    if (pv) previewQuiz(l);
    else if (l.watched) showQuiz(l);
    else $('.qts-quiz').innerHTML = '<p class="cr-note">영상을 끝까지 보면 퀴즈가 열립니다.</p>';
  }
  function videoBox() {      // 앞 편의 것을 비우고 다시 쓴다
    var v = VID;
    if (v) {
      ['ontimeupdate', 'onpause', 'onplay', 'onseeked', 'onerror', 'onended', 'onloadedmetadata'].forEach(function (k) { v[k] = null; });
      v.pause(); v.removeAttribute('src'); v.load();
    } else {
      v = VID = document.createElement('video');
      v.className = 'qts-video'; v.controls = true; v.preload = 'metadata';
      v.setAttribute('playsinline', ''); v.setAttribute('controlslist', 'nodownload');
    }
    $('[data-video]').appendChild(v);
    return v;
  }
  function playVideo(l, auto) {
    var v = videoBox(), seq = SEQ, msg = $('[data-v]'), LS = 'wpc_qts_' + X.sess.uid + '_' + (ST.run ? ST.run.id : '') + '_' + l.no, free = l.watched || previewing(l), far = 0, retried = false;
    try { far = +localStorage.getItem(LS) || 0; } catch (e) { }
    if (!l.key) { msg.textContent = '영상을 준비하고 있습니다.'; return; }
    function src(at) {
      return fileUrl(l.key).then(function (u) {
        if (seq !== SEQ || !document.body.contains(v)) return;
        v.src = u;
        v.onloadedmetadata = function () { v.onloadedmetadata = null; if (at) v.currentTime = Math.min(at, v.duration - 1); };
        if (!auto) return;
        auto = false;
        var p = v.play();
        if (p) p.catch(function (e) { if (seq === SEQ && e && e.name === 'NotAllowedError') msg.textContent = '저절로 재생되지 않았습니다. 재생 단추를 눌러 주십시오.'; });
      }).catch(function (e) { msg.textContent = why(e); });
    }
    function keep() { try { localStorage.setItem(LS, String(Math.floor(far))); } catch (e) { } }
    src(free ? 0 : far);
    // 처음 볼 때는 아직 안 본 곳으로 건너뛰지 못한다(본 데까지는 자유롭게). 마친 뒤에는 마음대로
    v.ontimeupdate = function () { if (!v.seeking && v.currentTime > far && v.currentTime - far < 3) { far = v.currentTime; if (Math.floor(far) % 5 === 0) keep(); } };
    v.onpause = keep;
    v.onplay = function () { if (v.readyState) msg.textContent = ''; stopNext(); };      // 다시 보면 이어지기를 멈춘다
    v.onseeked = function () { if (!free && v.currentTime > far + 1.5) v.currentTime = far; };      // seeking 안에서 되돌리면 크롬이 멈춘다
    v.onerror = function () {      // 서명 주소의 시간이 지났을 때 한 번 다시 받는다
      if (retried || !v.src) { msg.textContent = '영상을 불러오지 못했습니다. 화면을 새로 고쳐 주십시오.'; return; }
      retried = true; src(v.currentTime || far);
    };
    function done() {
      msg.textContent = '';
      call('qts_watched', { p_edu: ST.run.id, p_no: l.no }).then(function () {
        free = true; l.watched = true;
        if (seq === SEQ) showQuiz(l, function () { countNext(l); });
      }).catch(function (e) {
        if (seq !== SEQ) return;
        msg.innerHTML = esc(why(e)) + ' <button type="button" class="cr-line cr-sm">퀴즈 열기</button>';
        msg.querySelector('button').onclick = done;
      });
    }
    v.onended = function () {
      small(v);
      if (previewing(l) || l.watched) countNext(l);
      else if (far > v.duration - 3) done();
    };
  }
  function small(v) {      // 전체 화면이면 풀어서 퀴즈가 보이게
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(function () { });
      else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
      else if (v.webkitDisplayingFullscreen) v.webkitExitFullscreen();
    } catch (e) { }
  }

  /* ── 다음 편으로 이어지기 ── */
  var TICK = 0;
  function stopNext() {
    clearInterval(TICK); TICK = 0;
    var box = $('.qts-next');
    if (box) { box.hidden = true; box.innerHTML = ''; }
  }
  function goNext(no) { stopNext(); AUTO = no; X.swap('#qt/' + no); }      // 칸을 쌓지 않는다 — 뒤로 가면 바로 강의 차례
  function countNext(l) {
    var box = $('.qts-next'), seq = SEQ, no = l.no + 1, pv = previewing(l);
    if (!box || (VID && !VID.paused && !VID.ended)) return;      // 기다리는 사이 다시 보기 시작함
    stopNext();
    box.hidden = false;
    var next = ST.lessons.filter(function (x) { return x.no === no && x.key && (pv || x.published); })[0];
    var left = pv ? 0 : ST.lessons.filter(function (x) { return x !== l && x.published && x.watched && !x.passed; }).length;
    if (!pv && l.no % WEEK === 0 && l.no < TOTAL) {      // 한 주의 마지막 편에서는 이어지지 않고 과제로 안내한다
      var w = weekOf(l.no), t = taskOf(w), on = weekOn(w + 1), todo = !t || t.returned;
      box.innerHTML = '<p>' + w + '주 마지막 강의입니다.' + (left ? ' 풀지 않은 퀴즈가 ' + left + '개 있습니다.' : '') + (todo && !on ? ' 과제를 올려 주십시오.' : '') + (on ? '' : ' ' + (w + 1) + '주는 ' + weekNote(w + 1) + '.') + '</p>' +
        (todo ? '<a class="cr-btn cr-sm" href="#qt/task/' + w + '">' + w + '주 과제 올리기</a>' : '') + (on && next ? '<a class="cr-line cr-sm" href="#qt/' + no + '">' + no + '편 보기</a>' : '<a class="cr-line cr-sm" href="#qt">강의 차례</a>');
    } else if (!next) {
      box.innerHTML = '<p>' + (l.no === TOTAL ? '마지막 강의입니다.' : no + '편은 아직 준비 중입니다.') + (left ? ' 풀지 않은 퀴즈가 ' + left + '개 있습니다.' : '') + '</p><a class="cr-line cr-sm" href="#qt">강의 차례</a>';
    } else {
      var end = Date.now() + NEXT_SEC * 1000;
      box.innerHTML = '<p><b data-sec>' + NEXT_SEC + '</b>초 뒤 ' + no + '편이 이어집니다.</p><button type="button" class="cr-line cr-sm" data-go>지금 보기</button><button type="button" class="cr-line cr-sm" data-stay>멈추기</button>';
      box.querySelector('[data-go]').onclick = function () { goNext(no); };
      box.querySelector('[data-stay]').onclick = function () { clearInterval(TICK); TICK = 0; box.querySelector('p').textContent = '이어지기를 멈췄습니다.'; this.remove(); };
      TICK = setInterval(function () {
        if (seq !== SEQ || !document.body.contains(box)) { clearInterval(TICK); return; }
        var s = Math.ceil((end - Date.now()) / 1000);
        if (s <= 0) return goNext(no);
        box.querySelector('[data-sec]').textContent = s;
      }, 250);
    }
    var q = $('.qts-quiz').getBoundingClientRect();
    if (q.bottom > window.innerHeight || q.top < 0) box.scrollIntoView({ block: 'start' });      // 퀴즈가 화면에 들어오게
  }
  function previewQuiz(l) {
    var box = $('.qts-quiz'), head = l.published ? '' : '<p class="cr-warn">공개 전입니다. 관리자에게만 보입니다.</p>';
    box.innerHTML = head;
    call('qts_admin_quiz', { p_no: l.no }).then(function (z) {
      if (!document.body.contains(box)) return;
      box.innerHTML = head + '<h3>퀴즈 미리 보기</h3><p class="cr-ex-q">' + esc(z.q) + '</p><div class="cr-opts">' + z.o.map(function (o, i) {
        return '<div class="cr-opt' + (i === z.a ? ' is-right' : '') + '"><span>' + esc(o) + (i === z.a ? ' (정답)' : '') + '</span></div>';
      }).join('') + '</div><div class="qts-res"><p>' + esc(z.ex || '') + '</p></div>';
    }).catch(function (e) { if (document.body.contains(box)) box.innerHTML = head + '<p class="cr-note">' + esc(why(e)) + '</p>'; });
  }
  function showQuiz(l, then) {
    var box = $('.qts-quiz');
    call('qts_quiz', { p_edu: ST.run.id, p_no: l.no }).then(function (z) {
      if (!document.body.contains(box)) return;
      box.innerHTML = '<h3>퀴즈</h3><p class="cr-ex-q">' + esc(z.q) + '</p><div class="cr-opts">' + z.o.map(function (o, i) {
        return '<button type="button" class="cr-opt" data-i="' + i + '"><span>' + esc(o) + '</span></button>';
      }).join('') + '</div><div class="qts-res" role="status"></div>';
      var btns = Array.prototype.slice.call(box.querySelectorAll('.cr-opt')), res = box.querySelector('.qts-res');
      function right(i, ex) {
        btns.forEach(function (b, k) { b.disabled = true; b.classList.toggle('is-right', k === i); b.classList.remove('is-wrong'); });
        res.innerHTML = '<p><b>맞았습니다.</b> ' + esc(ex || '') + '</p>';
      }
      if (z.passed) return right(z.a, z.ex);
      btns.forEach(function (b, i) {
        b.onclick = function () {
          btns.forEach(function (x) { x.disabled = true; x.classList.remove('is-wrong'); });
          call('qts_answer', { p_edu: ST.run.id, p_no: l.no, p_pick: i }).then(function (r) {
            if (r.right) { l.passed = true; return right(i, r.ex); }
            b.classList.add('is-wrong');
            res.innerHTML = '<p><b>다시 생각해 보십시오.</b> 영상을 다시 보고 풀어도 됩니다.</p>';
            btns.forEach(function (x) { x.disabled = x === b; });
          }).catch(function (e) { res.textContent = why(e); btns.forEach(function (x) { x.disabled = false; }); });
        };
      });
    }).catch(function (e) { if (document.body.contains(box)) box.innerHTML = '<p class="cr-note">' + esc(why(e)) + '</p>'; })
      .then(function () { if (then && document.body.contains(box)) then(); });
  }

  /* ═════════════ 과제 내기 ═════════════ */
  function noTask(w) {      // 교재의 QR 로 왔는데 수강생이 아닐 때
    var open = ST.run && ST.run.applying && !ST.status;
    card('<h2>QT 학교 ' + w + '주 과제</h2><p>' + (ST.status === 'active' ? w + '주 과제는 ' + w + '주 강의가 열린 뒤에 올릴 수 있습니다. ' + (weekNote(w) ? w + '주는 ' + weekNote(w) + '.' : '') : ST.status === 'pending' ? '신청을 확인하고 있습니다. 수강이 허락되면 과제를 올릴 수 있습니다.' : ST.status === 'stopped' ? '지금은 과제를 올릴 수 없습니다. 교회에 문의해 주십시오.'
      : '수강생만 과제를 올릴 수 있습니다.' + (open ? ' 먼저 수강신청을 해 주십시오.' : ' 다른 계정으로 신청하셨다면 그 계정으로 로그인해 주십시오.')) + '</p><div class="cr-acts">' + (open ? '<a class="cr-btn" href="#qt">수강신청하기</a>' : ST.status === 'active' ? '<a class="cr-btn" href="#qt">QT 학교로 가기</a>' : '<a class="cr-line" href="#">강의실 첫 화면</a>') + '</div>');
  }
  function renderTask(w) {
    var t = taskOf(w), files = t ? t.files.slice() : [], sheet = ST.files.filter(function (f) { return f.published && f.week === w; })[0], locked = !!ST.cert;
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#qt">‹ QT 학교</a></div><article class="cr-lesson"><header class="cr-l-head"><p class="cr-l-eye">' + esc(runName(ST.run)) + '</p><h2>' + w + '주 과제</h2>' +
      (t ? '<p class="cr-l-meta">' + (t.returned ? '다시 내 주십시오' : kd(t.at) + '에 냈습니다') + '</p>' : '') + '</header>' +
      (t && t.returned && t.reply ? '<p class="cr-warn">' + esc(t.reply) + '</p>' : '') +
      (sheet ? '<div class="cr-acts" style="margin-top:16px"><button type="button" class="cr-line" data-sheet>과제지 내려받기</button></div>' : '') +
      (locked ? '' : '<p class="qts-how">교재 과제 첫 쪽의 \'마침\' 표를 찍어 올려 주세요. 한 주에 나흘 이상 하시면 됩니다.' + (w === WEEKS ? ' 4주는 D형 큐티 두 쪽도 펼쳐서 함께 찍어 올려 주세요.' : '') + '</p>' +
        '<div class="cr-acts"><label class="cr-btn qts-pick qts-cam">사진 찍어 올리기<input type="file" accept="image/*" capture="environment"></label><label class="cr-line qts-pick">사진 · PDF 고르기<input type="file" multiple accept="image/*,.pdf"></label></div>') +
      '<div class="qts-tf"></div>' +
      '<label class="qts-field">글로 쓰기(선택)<textarea maxlength="5000" rows="4"' + (locked ? ' disabled' : '') + '>' + esc(t ? t.note : '') + '</textarea></label>' +
      (locked ? '' : '<div class="cr-l-foot"><span class="qts-msg" role="status"></span><button type="button" class="cr-btn" data-send>' + (t ? '다시 내기' : '과제 내기') + '</button></div>') + '</article>');
    var msg = $('.qts-msg') || document.createElement('span'), send = $('[data-send]');
    function draw() {
      $('.qts-tf').innerHTML = files.map(function (f, i) {
        return '<p>' + (f.path ? taskFilesHTML([f]) : f.url ? '<span class="qts-photo"><img src="' + f.url + '" alt="' + esc(f.name) + '"></span>' : esc(f.name)) + (locked ? '' : ' <button type="button" class="cr-line cr-sm" data-rm="' + i + '" aria-label="' + esc(f.name) + ' 빼기">빼기</button>') + '</p>';
      }).join('');
      bindTaskFiles(msg);
      showPhotos(X.root);
      each('[data-rm]', function (b) { b.onclick = function () { files.splice(+b.getAttribute('data-rm'), 1); draw(); }; });
    }
    draw();
    if (sheet) $('[data-sheet]').onclick = function () { fileUrl(sheet.key).then(function (u) { location.href = u + '&dl=' + encodeURIComponent(sheet.name); }, function (e) { msg.textContent = why(e); }); };
    if (locked) return;
    each('.qts-pick input', function (pick) {
      pick.onchange = function () {
        Array.prototype.forEach.call(pick.files, function (f) { files.push({ name: f.name, file: f, url: /^image\//.test(f.type) ? URL.createObjectURL(f) : '' }); });
        pick.value = ''; msg.textContent = ''; draw();
      };
    });
    send.onclick = function () {
      var note = $('textarea').value.trim();
      if (!note && !files.length) { msg.textContent = '과제를 찍어 올려 주십시오.'; return; }
      if (files.length > 10) { msg.textContent = '파일은 10개까지 낼 수 있습니다.'; return; }
      send.disabled = true; msg.textContent = '내는 중…';
      load().then(function () {      // 로그인 토큰을 먼저 새로 받아 둔다
        return files.reduce(function (p, f) { return p.then(function () { return f.path ? null : putTask(w, f); }); }, Promise.resolve());
      }).then(function () {
        return call('qts_task_save', { p_edu: ST.run.id, p_week: w, p_note: note, p_files: files.map(function (f) { return { path: f.path, name: f.name }; }) });
      }).then(function () { X.up('#qt'); }, function (e) { send.disabled = false; msg.textContent = why(e); draw(); });
    };
  }
  function putTask(w, f) {
    return window.ChurchUpload.compressImage(f.file).then(function (file) {
      var name = String(file.name), ext = (name.toLowerCase().match(/\.([a-z0-9]{1,5})$/) || [])[1] || '';
      var type = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf' }[ext];
      if (!type) throw new Error(f.name + ': 사진이나 PDF만 낼 수 있습니다.');
      if (file.size > TASK_MB * 1024 * 1024) throw new Error(f.name + ': ' + TASK_MB + 'MB 가 넘습니다.');
      var path = ST.run.id + '/' + X.sess.uid + '/' + w + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
      return storage('POST', 'qts_tasks/' + path, file, type).then(function () { f.path = path; });
    });
  }

  /* ═════════════ 관리자 ═════════════ */
  // 파일 이름으로 무엇인지 안다
  function kindOf(name) {
    var n = String(name).normalize('NFC'), m = n.match(/^qt-0*(\d{1,2})\.(mp4|json)$/i);
    if (m && +m[1] >= 1 && +m[1] <= TOTAL) return { type: m[2].toLowerCase(), no: +m[1] };
    if (/\.pdf$/i.test(n)) {
      var w = n.match(/_([1-4])주_/);
      return { type: 'pdf', name: n, week: w ? +w[1] : null, title: n.replace(/\.pdf$/i, '').replace(/_/g, ' ') };
    }
    return null;
  }
  function sendFile(file, say) {
    if (file.size > MAX_MB * 1024 * 1024) return Promise.reject(new Error(MAX_MB + 'MB 가 넘습니다. 줄여서 올려 주십시오.'));
    return window.ChurchUpload.upload(file, { folder: 'resources', compress: false, onProgress: function (p) { say('올리는 중 ' + Math.round(p * 100) + '%'); } })
      .then(function (d) { if (!d || !d.key) throw new Error('올리지 못했습니다.'); return d.key; });
  }
  function takeFile(file, say) {
    var k = kindOf(file.name);
    if (!k) return Promise.reject(new Error('이름을 알아볼 수 없습니다. qt-01.mp4 · qt-01.json · PDF 만 받습니다.'));
    if (k.type === 'json') {
      return file.text().then(function (t) {
        var d; try { d = JSON.parse(t.replace(/^\uFEFF/, '')); } catch (e) { throw new Error('JSON 형식이 올바르지 않습니다.'); }
        return call('qts_admin_lesson', { p_no: k.no, p_info: d });
      });
    }
    return load().then(function () {
      if (k.type !== 'pdf' || k.week) return sendFile(file, say);
      var path = 'qts_books/' + Date.now() + '-textbook.pdf';      // 교재는 내려받는 주소가 없는 보관함으로
      return storage('POST', path, file, 'application/pdf').then(function () { return path; });
    }).then(function (key) {      // load: 로그인 토큰을 먼저 새로 받아 둔다
      return k.type === 'mp4' ? call('qts_admin_lesson', { p_no: k.no, p_key: key })
        : call('qts_admin_file', { p_name: k.name, p_title: k.title, p_week: k.week, p_key: key });
    });
  }
  var LOG = [];      // 올린 결과 — 화면을 다시 그려도 남긴다
  function pubBtn(what, id, on, ready) {
    return '<button type="button" class="cr-line cr-sm" data-pub="' + what + '" data-id="' + id + '" data-on="' + (on ? '' : '1') + '"' + (ready ? '' : ' disabled') + '>' + (on ? '내리기' : '공개하기') + '</button>';
  }
  function renderManage() {
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#qt">‹ QT 학교</a></div><header class="cr-l-head"><h2>QT 학교 강의 올리기</h2><p class="cr-l-meta">신청과 수강생은 <a href="affairs.html?tab=edu">교육관리</a>에서 봅니다.</p></header>' +
      '<section class="qts-week"><h3>파일 올리기</h3><p class="cr-note">qt-01.mp4, qt-01.json, PDF를 한꺼번에 고를 수 있습니다. 올린 뒤 아래에서 공개합니다.</p>' +
      '<label class="cr-btn qts-pick">파일 고르기<input type="file" multiple accept=".mp4,.json,.pdf"></label><ul class="qts-log" role="status"></ul></section>' +
      '<section class="qts-week"><h3>강의</h3><ol>' + (ST.lessons.map(function (l) {
        var ready = l.key && l.quiz;
        return '<li><div><span class="n">' + l.no + '</span><span class="t"><b>' + esc(l.title || l.no + '편') + '</b><small>영상 ' + (l.key ? '있음' : '없음') + ' · 퀴즈 ' + (l.quiz ? '있음' : '없음') + (l.published ? ' · 공개 중' : '') + '</small></span>' +
          (l.key ? '<a class="cr-line cr-sm" href="#qt/' + l.no + '">보기</a>' : '') + pubBtn('lesson', l.no, l.published, ready || l.published) + '</div></li>';
      }).join('') || '<li><div>아직 올린 강의가 없습니다.</div></li>') + '</ol></section>' +
      (ST.files.length ? '<section class="qts-week"><h3>자료</h3><ol>' + ST.files.map(function (f) {
        return '<li><div><span class="t"><b>' + esc(f.title) + '</b><small>' + (f.published ? '공개 중' : '공개 전') + (f.week ? '' : ' · 화면에서만 봅니다') + '</small></span>' + (!f.week && books().length ? '<a class="cr-line cr-sm" href="#qt/book">보기</a>' : '') + pubBtn('file', f.id, f.published, true) + '</div></li>';
      }).join('') + '</ol></section>' : '') + '<p class="qts-msg" data-pub-msg role="status"></p>');
    bindManage();
  }
  function drawLog() {
    var ul = $('.qts-log');
    if (ul) ul.innerHTML = LOG.map(function (x) { return '<li class="' + (x.bad ? 'is-bad' : '') + '"><b>' + esc(x.name) + '</b> ' + esc(x.text) + '</li>'; }).join('');
  }
  function bindManage() {
    drawLog();
    var pick = $('.qts-pick input');
    pick.onchange = function () {
      var files = Array.prototype.slice.call(pick.files);
      if (!files.length) return;
      pick.disabled = true;
      LOG = files.map(function (f) { return { name: f.name, text: '기다리는 중' }; });
      drawLog();
      files.reduce(function (p, f, i) {
        return p.then(function () {
          return takeFile(f, function (t) { LOG[i].text = t; drawLog(); })
            .then(function () { LOG[i].text = '올렸습니다'; }, function (e) { LOG[i].text = why(e); LOG[i].bad = true; }).then(drawLog);
        });
      }, Promise.resolve()).then(function () { if (/^#qt\/manage/.test(location.hash)) X.rerender(); });
    };
    each('[data-pub]', function (b) {
      b.onclick = function () {
        b.disabled = true;
        call('qts_admin_publish', { p_what: b.getAttribute('data-pub'), p_id: +b.getAttribute('data-id'), p_on: !!b.getAttribute('data-on') })
          .then(X.rerender, function (e) { b.disabled = false; $('[data-pub-msg]').textContent = why(e); });
      };
    });
  }

  /* ═════════════ 기수 운영(교육관리에서 연다) — 공지 → 신청 받기 → 수강생 → 수료증 ═════════════ */
  function run(id, ctx) {
    X = ctx;
    var seq = ++SEQ;
    call('qts_admin_state', { p_edu: id }).then(function (r) { if (seq === SEQ) renderRun(r); }, function (e) {
      if (seq === SEQ) card('<h2>QT 학교</h2><p>' + esc(X.notReady(e) ? 'supabase/20261227_1000_qt_school.sql 을 먼저 실행해 주십시오.' : why(e)) + '</p>');
    });
  }
  function noticeText(r) {
    return runName(r) + ' 수강생을 모집합니다.\n\n' + (r.start_by === 'sunday' ? '기간: 교재 수령하기를 누른 뒤 주일부터 4주(보충 1주)\n' : r.from ? '기간: ' + kd(r.from) + (r.to ? ' ~ ' + kd(r.to) : '부터') + '\n' : '') + '내용: 4주 동안 5분 영상 28편과 퀴즈, 주차별 과제\n교재: 수강을 허락받은 뒤 책으로 받고, 강의실에서 교재 수령하기를 누르면 화면으로도 봅니다.\n' +
      (r.fee ? '수강료: ' + won(r.fee) + '(교재 포함). 입금이 확인되면 수강이 허락됩니다. 입금 계좌는 신청 화면에서 안내합니다.\n' : '') +
      (r.apply_to ? '신청 마감: ' + kd(r.apply_to) + '\n' : '') + '신청: 홈페이지에 로그인한 뒤 강의실의 QT 학교에서 신청해 주십시오.' + (r.content ? '\n\n' + r.content : '');
  }
  var STARTS = {      // 반마다 강의가 열리는 때(서버 qts_runs.start_by)
    run: ['시작일에 함께', '교육관리에 적은 시작일에 모두 열립니다.'],
    receipt: ['교재 수령하기를 누르면', '시작일 전에 누르면 시작일에, 그 뒤에 누르면 바로 열립니다. 끝나는 날은 모두 같습니다.'],
    sunday: ['교재 수령하기를 누른 뒤 주일에', '주일에 누르면 그날, 다른 요일이면 다음 주일에 열립니다. 4주와 보충 1주를 그 주일부터 셉니다.']
  };
  function renderRun(r) {
    var act = r.people.filter(function (p) { return p.status === 'active'; }), wait = r.people.filter(function (p) { return p.status === 'pending'; }), stop = r.people.filter(function (p) { return p.status === 'stopped'; });
    wait.sort(function (a, b) { return !!b.paid - !!a.paid; });      // 입금된 분부터 — 입금은 담당자가 확인하고, 담임목사는 입금된 분을 허락한다
    var gated = !!r.start_by && r.start_by !== 'run';
    var btn = function (p, to, label) { return '<button type="button" class="cr-line cr-sm" data-user="' + esc(p.id) + '" data-to="' + to + '">' + label + '</button>'; };
    var pay = function (p) { return r.fee ? ' · ' + (p.paid ? day(p.paid) + ' 입금 확인' : '입금 전') : ''; };
    var link = function (p) { return p.linked ? '' : ' · 교적에 이어지지 않음'; };
    setHTML('<header class="cr-l-head"><h2>' + esc(runName(r)) + ' 운영</h2><p class="cr-l-meta">공개한 강의 ' + r.published + '/' + TOTAL + '편 · <a href="classroom.html#qt/manage">강의 올리기</a></p></header><p class="qts-msg" data-run-msg role="alert"></p>' +
      '<section class="qts-week"><h3>1. 공지</h3>' + (r.noticed_at ? '<p class="cr-note">' + day(r.noticed_at) + '에 공지했습니다.</p>' : '') +
      '<details' + (r.noticed_at ? '' : ' open') + '><summary>공지 쓰기</summary><label class="qts-field">제목<input type="text" data-nt maxlength="100" value="' + esc(runName(r) + ' 수강생 모집') + '"></label>' +
      '<label class="qts-field">내용<textarea data-nb rows="8">' + esc(noticeText(r)) + '</textarea></label><button type="button" class="cr-btn" data-notice>공지 올리기</button></details></section>' +
      '<section class="qts-week"><h3>2. 수강신청</h3><p class="cr-note">' + (r.applying ? '신청을 받고 있습니다' + (r.apply_to ? ' (' + kd(r.apply_to) + '까지)' : '') + '.' : r.state === 'open' ? '신청 마감일이 지났습니다.' : r.state === 'closed' ? '신청을 마감했습니다.' : '아직 신청을 받지 않습니다.') + '</p>' +
      '<div class="cr-acts" style="margin-top:10px"><label class="qts-field qts-date">마감일(선택)<input type="date" data-to-date value="' + esc(r.apply_to || '') + '"></label><button type="button" class="cr-btn" data-state="open">' + (r.applying ? '마감일 바꾸기' : '신청 받기') + '</button>' +
      (r.applying ? '<button type="button" class="cr-line" data-state="closed">마감하기</button>' : '') + '</div>' +
      '<details data-fee-box' + (r.fee ? '' : ' open') + '><summary>수강료: ' + (r.fee ? won(r.fee) : '없음') + '</summary><div class="cr-acts"><label class="qts-field qts-date">수강료(원, 교재 포함)<input type="number" data-fee min="0" max="1000000" step="1000" value="' + (r.fee || 0) + '"></label>' +
      '<label class="qts-field qts-date">입금 계좌를 가져올 신청서<select data-form><option value="">불러오는 중…</option></select></label><button type="button" class="cr-btn" data-fee-save disabled>저장</button></div></details>' +
      (r.start_by ? '<details><summary>강의가 열리는 때: ' + STARTS[r.start_by][0] + '</summary>' + Object.keys(STARTS).map(function (k) { return '<label class="qts-start"><input type="radio" name="qtsStart" value="' + k + '"' + (k === r.start_by ? ' checked' : '') + '><span><b>' + STARTS[k][0] + '</b><small>' + STARTS[k][1] + '</small></span></label>'; }).join('') + '<button type="button" class="cr-btn" data-start-save>저장</button></details>' : '') +
      '<ol style="margin-top:14px">' + (wait.map(function (p) { return '<li><div><span class="t"><b>' + esc(p.name) + '</b><small>' + kd(p.at) + ' 신청' + pay(p) + link(p) + '</small></span>' + (r.fee && !p.paid ? '<button type="button" class="cr-btn cr-sm" data-payok="' + esc(p.id) + '">입금 확인</button>' : '') + btn(p, 'active', r.fee && !p.paid ? '입금 전 허락' : '허락') + btn(p, 'stopped', '거절') + '</div></li>'; }).join('') || '<li><div>기다리는 신청이 없습니다.</div></li>') + '</ol></section>' +
      '<section class="qts-week"><h3>3. 수강 · 4. 수료증</h3><p class="cr-note" style="margin:0 0 10px">교재 수령 ' + act.filter(function (p) { return p.got; }).length + '/' + act.length + '명' + (r.from && r.from > new Date().toLocaleDateString('sv') ? ' · ' + kd(r.from) + ' 개강일부터 영상이 열립니다' : '') + '</p><ol>' + (act.map(function (p) {
        var n = p.tasks.filter(function (t) { return !t.returned; }).length;
        return '<li><div><span class="t"><b>' + esc(p.name) + '</b><small>강의 ' + p.passed + '/' + TOTAL + ' · 과제 ' + n + '/' + WEEKS + ' · ' + (p.got ? day(p.got) + ' 교재 수령' + (gated ? ', ' + kd(p.from) + '부터 수강' : '') : '<b>교재 수령 전</b>') + pay(p) + link(p) + '</small></span>' +
          (r.fee && !p.cert ? '<button type="button" class="cr-line cr-sm" data-payok="' + esc(p.id) + '"' + (p.paid ? ' data-off="1">입금 확인 취소' : '>입금 확인') + '</button>' : '') +
          (gated && !p.cert ? '<button type="button" class="cr-line cr-sm" data-gotok="' + esc(p.id) + '"' + (p.got ? ' data-off="1">교재 수령 취소' : '>대신 교재 수령') + '</button>' : '') +
          (p.cert ? '<a class="cr-line cr-sm" href="edu-print.html?done=' + p.cert.id + '" target="_blank" rel="noopener">' + esc(p.cert.no) + '</a><button type="button" class="cr-line cr-sm" data-void="' + p.cert.id + '" data-name="' + esc(p.name) + '">발급 취소</button>'
            : (p.ready ? '<button type="button" class="cr-btn cr-sm" data-cert="' + esc(p.id) + '"' + (p.linked ? '' : ' disabled') + '>수료증 발급</button>' : '') + btn(p, 'stopped', '멈추기')) + '</div>' +
          (p.tasks.length ? '<details class="qts-tasks"><summary>낸 과제 보기</summary><p class="cr-note">\'마침\' 표에 나흘 이상 표시되어 있으면 낸 것입니다. 모자라면 적을 말을 쓰고 다시 내게 해 주십시오.</p>' + p.tasks.map(function (t) {
            return '<div><b>' + t.week + '주</b> <small>' + kd(t.at) + (t.returned ? ' · 돌려보냄' : '') + '</small>' + (t.note ? '<p>' + esc(t.note) + '</p>' : '') + '<p>' + taskFilesHTML(t.files) + '</p>' +
              (t.returned || p.cert ? '' : '<div class="qts-ret"><input type="text" maxlength="1000" aria-label="돌려보내며 적을 말" placeholder="돌려보내며 적을 말"><button type="button" class="cr-line cr-sm" data-ret="' + t.week + '" data-user2="' + esc(p.id) + '">다시 내게 하기</button></div>') + '</div>';
          }).join('') + '</details>' : '') + '</li>';
      }).join('') || '<li><div>아직 수강생이 없습니다.</div></li>') + '</ol><p class="cr-note">28편 퀴즈와 4주 과제를 모두 마치면 발급 단추가 나옵니다.</p></section>' +
      (stop.length ? '<section class="qts-week"><h3>거절 · 멈춤</h3><ol>' + stop.map(function (p) { return '<li><div><span class="t"><b>' + esc(p.name) + '</b></span>' + btn(p, 'active', '허락') + '</div></li>'; }).join('') + '</ol></section>' : ''));
    var msg = $('[data-run-msg]');
    function go(b, p) {
      b.disabled = true; msg.textContent = '';
      p.then(function () { run(r.id, X); }, function (e) { b.disabled = false; msg.textContent = why(e); msg.scrollIntoView({ block: 'center' }); });
    }
    function on(sel, f) { each(sel, function (b) { b.onclick = function () { f(b); }; }); }
    on('[data-notice]', function (b) {
      var t = $('[data-nt]').value.trim(), body = $('[data-nb]').value;
      if (!t) { $('[data-nt]').focus(); return; }
      if (r.noticed_at && !confirm('이미 공지했습니다. 하나 더 올릴까요?')) return;
      go(b, X.api('POST', 'notices', { title: t, body: body, pinned: false, user_id: X.sess.uid, author_name: X.sess.name || '운평장로교회' }).then(function () { return call('qts_admin_run', { p_edu: r.id, p_noticed: true }); }));
    });
    on('[data-state]', function (b) { go(b, call('qts_admin_run', { p_edu: r.id, p_state: b.getAttribute('data-state'), p_to: $('[data-to-date]').value || null })); });
    on('[data-payok]', function (b) {
      var u = b.getAttribute('data-payok'), off = !!b.getAttribute('data-off');
      if (off && !confirm('입금 확인을 취소할까요? 수강은 그대로입니다.')) return;
      go(b, call('qts_admin_paid', { p_edu: r.id, p_user: u, p_on: !off }));
    });
    on('[data-gotok]', function (b) {
      var off = !!b.getAttribute('data-off');
      if (off && !confirm('교재 수령을 취소할까요? 다시 누를 때까지 강의와 교재가 닫힙니다. 본 강의와 과제 기록은 그대로입니다.')) return;
      go(b, call('qts_admin_got', { p_edu: r.id, p_user: b.getAttribute('data-gotok'), p_on: !off }));
    });
    on('[data-start-save]', function (b) { go(b, call('qts_admin_start', { p_edu: r.id, p_by: $('[name="qtsStart"]:checked').value })); });
    on('[data-fee-save]', function (b) { go(b, call('qts_admin_fee', { p_edu: r.id, p_fee: Math.round(+$('[data-fee]').value || 0), p_form: +$('[data-form]').value || null })); });
    X.api('GET', 'app_forms?select=id,title,pay_bank,pay_account,pay_holder&pay_account=neq.&order=id.desc').then(function (fs) {
      var sel = $('[data-form]');
      if (!sel) return;
      sel.innerHTML = '<option value="">고르지 않음</option>' + (fs || []).map(function (f) { return '<option value="' + f.id + '"' + (f.id === r.pay_form ? ' selected' : '') + '>' + esc(f.title + ' (' + f.pay_bank + ' ' + f.pay_account + ' ' + f.pay_holder + ')') + '</option>'; }).join('');
      $('[data-fee-save]').disabled = false;
    }).catch(function (e) { msg.textContent = '신청서 계좌를 불러오지 못했습니다. ' + why(e); });
    on('[data-user]', function (b) { go(b, call('qts_admin_enroll', { p_edu: r.id, p_user: b.getAttribute('data-user'), p_status: b.getAttribute('data-to') })); });
    on('[data-cert]', function (b) { go(b, call('qts_admin_cert', { p_edu: r.id, p_user: b.getAttribute('data-cert') })); });
    on('[data-void]', function (b) { if (confirm(b.getAttribute('data-name') + ' 님의 수료증 발급을 취소할까요?')) go(b, call('edu_complete_void', { p_id: +b.getAttribute('data-void'), p_void: true })); });
    on('[data-ret]', function (b) { go(b, call('qts_admin_return', { p_edu: r.id, p_user: b.getAttribute('data-user2'), p_week: +b.getAttribute('data-ret'), p_reply: b.previousSibling.value })); });
    bindTaskFiles(msg);
    each('.qts-tasks', function (d) { d.ontoggle = function () { if (d.open) showPhotos(d); }; });
  }

  /* ═════════════ 신청자 표(목회행정 대시보드에서 연다) ═════════════ */
  // 수강생마다 진도 — 마친 강의(퀴즈까지 맞힌 편) · 본 강의 · 과제 · 지금 열린 주 · 주차별
  function rateHTML(r) {
    var act = r.people.filter(function (p) { return p.status === 'active' && p.weeks; });
    if (!act.length) return '';
    var gated = r.start_by && r.start_by !== 'run', sum = 0;
    act.sort(function (a, b) { return b.passed - a.passed || (a.name < b.name ? -1 : 1); });
    act.forEach(function (p) { sum += p.passed; });
    return '<section class="qts-week"><h3>수강 진도 <small>' + act.length + '명 · 평균 ' + Math.round(sum / act.length / TOTAL * 100) + '%</small></h3><div class="qts-tbl qts-rate"><table><thead><tr><th>이름</th><th>진도율</th><th>지금</th><th>본 강의</th><th>맞힌 퀴즈</th><th>과제</th><th>1주</th><th>2주</th><th>3주</th><th>4주</th><th>마지막 수강</th></tr></thead><tbody>' + act.map(function (p) {
      var pc = Math.round(p.passed / TOTAL * 100), sent = p.tasks.filter(function (t) { return !t.returned; }).length;
      return '<tr><td><b>' + esc(p.name) + '</b></td><td><span class="cr-bar"><i style="width:' + pc + '%"></i></span> ' + pc + '%</td><td>' + (p.cert ? '수료' : p.open ? p.open + '주' : gated && !p.got ? '교재 수령 전' : '시작 전') + '</td><td>' + p.watched + '/' + TOTAL + '</td><td>' + p.passed + '/' + TOTAL + '</td><td>' + sent + '/' + WEEKS + '</td>' +
        p.weeks.map(function (n, i) {
          var t = p.tasks.filter(function (x) { return x.week === i + 1; })[0];
          return '<td>' + (p.open > i || n ? n + '/' + WEEK + (t ? t.returned ? '<small>과제 다시</small>' : '<small class="ok">과제 냄</small>' : '<small>과제 전</small>') : '·') + '</td>';
        }).join('') + '<td>' + (p.last ? day(p.last) : '-') + '</td></tr>';
    }).join('') + '</tbody></table></div><p class="cr-note">진도율은 28편 가운데 퀴즈까지 마친 강의의 비율입니다. 주차 칸의 숫자는 그 주 일곱 편 가운데 마친 편입니다.</p></section>';
  }
  function people(id, ctx) {
    X = ctx;
    var seq = ++SEQ;
    call('qts_admin_state', { p_edu: id }).then(function (r) {
      if (seq !== SEQ) return;
      var st = { pending: '허락 기다림', active: '수강', stopped: '거절 · 멈춤' };
      setHTML('<header class="cr-l-head"><h2>' + esc(runName(r)) + ' 신청자 ' + r.people.filter(function (p) { return p.status !== 'stopped'; }).length + '명</h2><p class="cr-l-meta">' + (r.applying ? '신청 받는 중' + (r.apply_to ? ' · ' + kd(r.apply_to) + '까지' : '') : '신청을 받고 있지 않습니다') + (r.from ? ' · ' + kd(r.from) + ' 개강' : '') + '</p></header>' + rateHTML(r) +
        (r.people.length ? '<section class="qts-week"><h3>신청</h3></section><div class="qts-tbl"><table><thead><tr><th>이름</th><th>신청한 날</th><th>상태</th>' + (r.fee ? '<th>입금</th>' : '') + '<th>교재</th><th>강의</th></tr></thead><tbody>' + r.people.map(function (p) {
          return '<tr><td><b>' + esc(p.name) + '</b></td><td>' + day(p.at) + '</td><td>' + (p.cert ? '수료' : st[p.status]) + '</td>' + (r.fee ? '<td>' + (p.paid ? day(p.paid) + ' 확인' : '입금 전') + '</td>' : '') + '<td>' + (p.got ? day(p.got) + ' 수령' : p.status === 'active' ? '수령 전' : '') + '</td><td>' + p.passed + '/' + TOTAL + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="cr-note">아직 신청한 분이 없습니다.</p>') +
        '<div class="cr-acts" style="margin-top:16px"><button type="button" class="cr-btn" data-run>입금 확인 · 허락하기</button></div>');
      $('[data-run]').onclick = function () { run(id, X); };
    }).catch(function (e) { if (seq === SEQ) card('<h2>QT 학교</h2><p>' + esc(why(e)) + '</p>'); });
  }

  window.WPCQtSchool = { render: render, mount: mount, run: run, people: people };
})();
