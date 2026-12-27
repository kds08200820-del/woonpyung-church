/* qt-school.js — 강의실 'QT 학교' (2026-12-27 담임목사 요청)
 *  · classroom.js 가 주소 #qt… 를 이 파일에 넘긴다: WPCQtSchool.render(rest, ctx) · 첫 화면 칸: mount(slot, ctx)
 *  · 서버: supabase/20261227_1000_qt_school.sql 의 rpc qts_*  — 실행 전이거나 과정을 열지 않았으면 첫 화면에 아무것도 보이지 않는다
 *    #qt          과정 — 수강신청 · 4주 28편 차례 · 자료
 *    #qt/<편>     강의 — 영상을 끝까지 보면 퀴즈가 열린다. 맞히면 그 편을 마친다
 *    #qt/manage   관리자 — 파일 올리기 · 공개 · 신청 방식 · 수강생
 *  · 올리는 파일 이름: qt-01.mp4 · qt-01.json(제목 · 소개 · 퀴즈) · PDF 자료. 여러 개를 한꺼번에 고를 수 있다
 *  · 영상 · 자료는 지키는 폴더(resources)에 두고, 수강 중인 사람만 6시간짜리 서명 주소로 연다(js/upload.js signUrls)
 */
console.log('[qt-school.js] v20261227qt1');

(function () {
  var TOTAL = 28, WEEK = 7, MAX_MB = 100;
  var X = null;      // classroom.js 가 넘기는 것: { root, api, rpc, esc, sess, openLogin, notReady, rerender }
  var ST = null;     // rpc qts_state 결과
  var SEQ = 0;       // 화면이 바뀐 뒤 늦게 온 응답을 버린다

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
  function open_() { return ST.lessons.filter(function (l) { return l.published; }); }
  function passed() { return open_().filter(function (l) { return l.passed; }).length; }
  function nextNo() { var l = open_().filter(function (x) { return !x.passed; })[0]; return l ? l.no : null; }
  function bar(n) {
    var p = Math.round(n / TOTAL * 100);
    return '<div class="cr-bar" role="progressbar" aria-label="QT 학교 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '"><i style="width:' + p + '%"></i></div>';
  }

  /* ═════════════ 강의실 첫 화면의 칸 ═════════════ */
  function mount(slot, ctx) {
    X = ctx;
    if (!slot) return;
    load().then(function () {
      if (!document.body.contains(slot) || (!ST.open && !ST.admin)) return;
      var n = passed(), label = !X.sess ? '로그인하고 신청하기' : ST.status === 'active' ? '이어서 배우기' : ST.status ? '신청 상태 보기' : ST.can ? '들어가기' : '수강신청';
      slot.innerHTML = '<article class="cr-course qts-home"><p class="cr-c-part">4주 과정 · 28편</p><h2>QT 학교</h2>' +
        '<p class="cr-c-sub">' + (ST.open ? '올라온 강의 ' + open_().length + '편' : '준비 중 · 관리자에게만 보입니다') + '</p>' +
        '<div class="cr-c-prog">' + (ST.status === 'active' ? '<div class="cr-c-stat"><span>마친 강의</span><b>' + n + '/' + TOTAL + '</b></div>' + bar(n) : '') +
        '<a class="cr-btn" href="#qt">' + label + '</a></div></article>';
      slot.hidden = false;
      if (!X.sess) slot.querySelector('a').onclick = function (e) { e.preventDefault(); X.openLogin(); };
    }).catch(function () { });
  }

  /* ═════════════ 화면 고르기 ═════════════ */
  function render(rest, ctx) {
    X = ctx;
    var seq = ++SEQ, p = (rest && rest[0]) || '';
    if (!X.sess) {
      card('<h2>QT 학교</h2><p>로그인한 뒤 들어올 수 있습니다.</p><div class="cr-acts"><button type="button" class="cr-btn" data-login>로그인</button><a class="cr-line" href="#">강의실 첫 화면</a></div>');
      $('[data-login]').onclick = X.openLogin;
      return;
    }
    if (!ST) setHTML('<p class="qt-loading">불러오는 중…</p>');
    load().then(function () {
      if (seq !== SEQ) return;
      if (!ST.open && !ST.admin) return card('<h2>QT 학교</h2><p>아직 준비하고 있습니다.</p><div class="cr-acts"><a class="cr-line" href="#">강의실 첫 화면</a></div>');
      if (p === 'manage' && ST.admin) return renderManage();
      var l = /^\d+$/.test(p) && ST.lessons.filter(function (x) { return x.no === +p; })[0];
      if (l && ST.can) return renderLesson(l);
      renderCourse();
    }).catch(function (e) {
      if (seq !== SEQ) return;
      card('<h2>QT 학교</h2><p>' + esc(X.notReady(e) ? '아직 준비하고 있습니다.' : why(e)) + '</p><div class="cr-acts"><a class="cr-line" href="#">강의실 첫 화면</a></div>');
    });
  }

  /* ═════════════ 과정 ═════════════ */
  function applyHTML() {
    if (ST.status === 'active') return '';
    if (ST.status === 'pending') return '<div class="cr-card qts-apply"><h2>신청했습니다</h2><p>승인되면 강의를 볼 수 있습니다.</p></div>';
    if (ST.status === 'stopped') return '<div class="cr-card qts-apply"><h2>수강이 멈춰 있습니다</h2><p>교회에 문의해 주십시오.</p></div>';
    return '<div class="cr-card qts-apply"><h2>수강신청</h2><p>' + (ST.mode === 'open' ? '신청하면 바로 들을 수 있습니다.' : '신청한 뒤 승인되면 들을 수 있습니다.') +
      '</p><div class="cr-acts"><button type="button" class="cr-btn" data-apply>신청하기</button></div><p class="qts-msg" role="status"></p></div>';
  }
  function renderCourse() {
    var by = {}, n = passed(), nx = nextNo(), html = '';
    ST.lessons.forEach(function (l) { by[l.no] = l; });
    for (var w = 1; w <= 4; w++) {
      html += '<section class="qts-week"><h3>' + w + '주</h3><ol>';
      for (var no = (w - 1) * WEEK + 1; no <= w * WEEK; no++) {
        var l = by[no], on = l && l.published;
        var tag = !on ? '준비 중' : l.passed ? '✓ 마침' : l.watched ? '퀴즈 남음' : '';
        var body = '<span class="n">' + no + '</span><span class="t"><b>' + esc(on ? l.title : no + '편') + '</b>' + (on && l.summary ? '<small>' + esc(l.summary) + '</small>' : '') + '</span><span class="s">' + tag + '</span>';
        html += '<li class="' + (!on ? 'is-off' : l.passed ? 'is-done' : '') + '">' + (on && ST.can ? '<a href="#qt/' + no + '">' + body + '</a>' : '<div>' + body + '</div>') + '</li>';
      }
      html += '</ol></section>';
    }
    var files = ST.files.filter(function (f) { return f.published; });
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#">‹ 강의실</a>' + (ST.admin ? '<a class="cr-line cr-sm" href="#qt/manage">관리</a>' : '') + '</div>' +
      '<header class="cr-l-head"><p class="cr-l-eye">4주 과정 · 28편</p><h2>QT 학교</h2></header>' + applyHTML() +
      (ST.status === 'active' ? '<div class="qts-prog"><div class="cr-c-stat"><span>' + (n === TOTAL ? '모두 마쳤습니다' : '마친 강의') + '</span><b>' + n + '/' + TOTAL + '</b></div>' + bar(n) +
        (nx ? '<a class="cr-btn" href="#qt/' + nx + '">' + nx + '편 보기</a>' : '') + '</div>' : '') + html +
      (files.length ? '<section class="qts-week"><h3>자료</h3><ol>' + files.map(function (f) {
        return '<li><div><span class="t"><b>' + esc(f.title) + '</b></span>' + (f.key ? '<button type="button" class="cr-line cr-sm" data-file="' + f.id + '">내려받기</button>' : '') + '</div></li>';
      }).join('') + '</ol><p class="qts-msg" data-file-msg role="status"></p></section>' : ''));
    var b = $('[data-apply]');
    if (b) b.onclick = function () {
      b.disabled = true;
      call('qts_apply').then(function () { X.rerender(); }, function (e) { b.disabled = false; $('.qts-msg').textContent = why(e); });
    };
    each('[data-file]', function (btn) {
      btn.onclick = function () {
        var f = files.filter(function (x) { return String(x.id) === btn.getAttribute('data-file'); })[0];
        btn.disabled = true;
        load().then(function () { return fileUrl(f.key); })
          .then(function (u) { location.href = u + '&dl=' + encodeURIComponent(f.name); }, function (e) { $('[data-file-msg]').textContent = why(e); })
          .then(function () { btn.disabled = false; });
      };
    });
  }

  /* ═════════════ 강의(한 편) ═════════════ */
  function renderLesson(l) {
    var on = open_(), i = on.indexOf(l), prev = on[i - 1], next = i >= 0 ? on[i + 1] : null;
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#qt">‹ QT 학교</a></div>' +
      '<article class="cr-lesson"><header class="cr-l-head"><p class="cr-l-eye">' + weekOf(l.no) + '주 · ' + l.no + '편</p><h2>' + esc(l.title) + '</h2>' +
      (l.summary ? '<p class="cr-l-meta">' + esc(l.summary) + '</p>' : '') + '</header>' +
      '<video class="qts-video" controls playsinline preload="metadata" controlslist="nodownload"></video><p class="qts-msg" data-v role="status"></p>' +
      '<section class="qts-quiz" aria-live="polite"></section>' +
      '<div class="cr-l-foot">' + (prev ? '<a class="cr-line" href="#qt/' + prev.no + '">‹ ' + prev.no + '편</a>' : '<span></span>') +
      (next ? '<a class="cr-line" href="#qt/' + next.no + '">' + next.no + '편 ›</a>' : '') + '</div></article>');
    playVideo(l);
    if (!l.published) $('.qts-quiz').innerHTML = '<p class="cr-warn">아직 공개하지 않은 강의입니다. 관리자에게만 보입니다.</p>';
    else if (l.watched) showQuiz(l);
    else $('.qts-quiz').innerHTML = '<p class="cr-note">영상을 끝까지 보면 퀴즈가 열립니다.</p>';
  }
  function playVideo(l) {
    var v = $('.qts-video'), msg = $('[data-v]'), LS = 'wpc_qts_' + X.sess.uid + '_' + l.no, free = l.watched || !l.published, far = 0, retried = false;
    try { far = +localStorage.getItem(LS) || 0; } catch (e) { }
    if (!l.key) { msg.textContent = '영상을 준비하고 있습니다.'; return; }
    function src(at) {
      return fileUrl(l.key).then(function (u) {
        if (!document.body.contains(v)) return;
        v.src = u;
        if (at) v.addEventListener('loadedmetadata', function () { v.currentTime = Math.min(at, v.duration - 1); }, { once: true });
      }).catch(function (e) { msg.textContent = why(e); });
    }
    function keep() { try { localStorage.setItem(LS, String(Math.floor(far))); } catch (e) { } }
    src(free ? 0 : far);
    // 처음 볼 때는 아직 안 본 곳으로 건너뛰지 못한다(본 데까지는 자유롭게). 마친 뒤에는 마음대로
    v.addEventListener('timeupdate', function () { if (!v.seeking && v.currentTime > far && v.currentTime - far < 3) { far = v.currentTime; if (Math.floor(far) % 5 === 0) keep(); } });
    v.addEventListener('pause', keep);
    v.addEventListener('seeking', function () { if (!free && v.currentTime > far + 1.5) v.currentTime = far; });
    v.addEventListener('error', function () {      // 서명 주소의 시간이 지났을 때 한 번 다시 받는다
      if (retried || !v.src) { msg.textContent = '영상을 불러오지 못했습니다. 화면을 새로 고쳐 주십시오.'; return; }
      retried = true; src(v.currentTime || far);
    });
    function done() {
      msg.textContent = '';
      call('qts_watched', { p_no: l.no }).then(function () {
        free = true; l.watched = true;
        if (document.body.contains(v)) showQuiz(l);
      }).catch(function (e) {
        if (!document.body.contains(v)) return;
        msg.innerHTML = esc(why(e)) + ' <button type="button" class="cr-line cr-sm">퀴즈 열기</button>';
        msg.querySelector('button').onclick = done;
      });
    }
    v.addEventListener('ended', function () { if (l.published && !l.watched) done(); });
  }
  function showQuiz(l) {
    var box = $('.qts-quiz');
    call('qts_quiz', { p_no: l.no }).then(function (z) {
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
          call('qts_answer', { p_no: l.no, p_pick: i }).then(function (r) {
            if (r.right) { l.passed = true; return right(i, r.ex); }
            b.classList.add('is-wrong');
            res.innerHTML = '<p><b>다시 생각해 보십시오.</b> 영상을 다시 보고 풀어도 됩니다.</p>';
            btns.forEach(function (x) { x.disabled = x === b; });
          }).catch(function (e) { res.textContent = why(e); btns.forEach(function (x) { x.disabled = false; }); });
        };
      });
    }).catch(function (e) { if (document.body.contains(box)) box.innerHTML = '<p class="cr-note">' + esc(why(e)) + '</p>'; });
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
    return load().then(function () { return sendFile(file, say); }).then(function (key) {      // load: 로그인 토큰을 먼저 새로 받아 둔다
      return k.type === 'mp4' ? call('qts_admin_lesson', { p_no: k.no, p_key: key })
        : call('qts_admin_file', { p_name: k.name, p_title: k.title, p_week: k.week, p_key: key });
    });
  }
  var LOG = [];      // 올린 결과 — 화면을 다시 그려도 남긴다
  function pubBtn(what, id, on, ready) {
    return '<button type="button" class="cr-line cr-sm" data-pub="' + what + '" data-id="' + id + '" data-on="' + (on ? '' : '1') + '"' + (ready ? '' : ' disabled') + '>' + (on ? '내리기' : '공개하기') + '</button>';
  }
  function renderManage() {
    setHTML('<div class="qts-top"><a class="cr-nav-back" href="#qt">‹ QT 학교</a></div><header class="cr-l-head"><h2>QT 학교 관리</h2></header>' +
      '<section class="qts-week qts-set"><h3>과정</h3><label><input type="checkbox" data-open' + (ST.open ? ' checked' : '') + '> 성도에게 보이기</label>' +
      '<label><input type="checkbox" data-mode' + (ST.mode === 'approve' ? ' checked' : '') + '> 승인한 사람만 수강</label><p class="qts-msg" data-set role="status"></p></section>' +
      '<section class="qts-week"><h3>파일 올리기</h3><p class="cr-note">qt-01.mp4, qt-01.json, PDF를 한꺼번에 고를 수 있습니다. 올린 뒤 아래에서 공개합니다.</p>' +
      '<label class="cr-btn qts-pick">파일 고르기<input type="file" multiple accept=".mp4,.json,.pdf"></label><ul class="qts-log" role="status"></ul></section>' +
      '<section class="qts-week"><h3>강의</h3><ol>' + (ST.lessons.map(function (l) {
        var ready = l.key && l.quiz;
        return '<li><div><span class="n">' + l.no + '</span><span class="t"><b>' + esc(l.title || l.no + '편') + '</b><small>영상 ' + (l.key ? '있음' : '없음') + ' · 퀴즈 ' + (l.quiz ? '있음' : '없음') + (l.published ? ' · 공개 중' : '') + '</small></span>' +
          (l.key ? '<a class="cr-line cr-sm" href="#qt/' + l.no + '">보기</a>' : '') + pubBtn('lesson', l.no, l.published, ready || l.published) + '</div></li>';
      }).join('') || '<li><div>아직 올린 강의가 없습니다.</div></li>') + '</ol></section>' +
      (ST.files.length ? '<section class="qts-week"><h3>자료</h3><ol>' + ST.files.map(function (f) {
        return '<li><div><span class="t"><b>' + esc(f.title) + '</b><small>' + (f.published ? '공개 중' : '공개 전') + '</small></span>' + pubBtn('file', f.id, f.published, true) + '</div></li>';
      }).join('') + '</ol></section>' : '') + '<p class="qts-msg" data-pub-msg role="status"></p>' +
      '<section class="qts-week"><h3>수강생</h3><ol data-people><li><div>불러오는 중…</div></li></ol></section>');
    bindManage();
  }
  function drawLog() {
    var ul = $('.qts-log');
    if (ul) ul.innerHTML = LOG.map(function (x) { return '<li class="' + (x.bad ? 'is-bad' : '') + '"><b>' + esc(x.name) + '</b> ' + esc(x.text) + '</li>'; }).join('');
  }
  function bindManage() {
    var setMsg = $('[data-set]');
    function setting(el, args) {
      el.onchange = function () { el.disabled = true; call('qts_admin_settings', args(el.checked)).then(X.rerender, function (e) { el.checked = !el.checked; el.disabled = false; setMsg.textContent = why(e); }); };
    }
    setting($('[data-open]'), function (c) { return { p_open: c }; });
    setting($('[data-mode]'), function (c) { return { p_mode: c ? 'approve' : 'open' }; });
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
    var box = $('[data-people]');
    call('qts_admin_people').then(function (r) {
      box.innerHTML = r.people.map(function (p) {
        var act = p.status === 'active' ? 'stopped' : 'active';
        return '<li><div><span class="t"><b>' + esc(p.name) + '</b><small>' + ({ pending: '승인 기다림', active: '수강 중', stopped: '멈춤' })[p.status] + ' · 마친 강의 ' + p.passed + '/' + TOTAL + '</small></span>' +
          '<button type="button" class="cr-line cr-sm" data-user="' + esc(p.id) + '" data-to="' + act + '">' + (p.status === 'pending' ? '승인하기' : act === 'active' ? '다시 열기' : '멈추기') + '</button></div></li>';
      }).join('') || '<li><div>아직 신청한 분이 없습니다.</div></li>';
      Array.prototype.forEach.call(box.querySelectorAll('[data-user]'), function (b) {
        b.onclick = function () {
          b.disabled = true;
          call('qts_admin_enroll', { p_user: b.getAttribute('data-user'), p_status: b.getAttribute('data-to') }).then(X.rerender, function (e) { b.disabled = false; $('[data-pub-msg]').textContent = why(e); });
        };
      });
    }).catch(function (e) { box.innerHTML = '<li><div>' + esc(why(e)) + '</div></li>'; });
  }

  window.WPCQtSchool = { render: render, mount: mount, kindOf: kindOf };
})();
