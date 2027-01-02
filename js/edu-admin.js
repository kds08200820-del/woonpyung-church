/* edu-admin.js — 목회행정: 강의실(학습·세례(입교)·유아세례 교육과정) 이수자·수강 현황·증명서 (2026-10-25 담임목사 지시)
 *  affairs.js 대시보드가 불러 WPCEduAdmin.dash(panel, ctx) 로 연다. ctx = { api, esc, note, pushBackClose }
 *  · 대시보드: '교육 · 강의실' 숫자 카드 3개 + '교육 이수자 명단' 표(시험지 PDF · 증명서 발급 · 교적 연결)
 *  · 창: 이수자 / 수강 현황 / 증명서 대장 — 증명서 직접 발급(강의실 밖에서 문답한 성도도), 취소 표시
 *  · 증명서 발급: rpc edu_cert_issue → 번호(2026-학-001)·자료실(member_files) 항목 → edu-print.html?cert= 인쇄
 *    '교적 신급·세례일도 바꾸기' 를 고르면 교적(gyojeok)도 WPF.call('updateGyojeok') 로 함께 고친다
 *  · 유아세례: 부모가 공부·시험을 보고, 증명서는 자녀 이름으로(교적에서 자녀를 고름) · 부모 이름은 parents 칼럼
 *  자료: supabase/20261025_1600_edu_classroom.sql (실행 전에는 카드에 '준비 중' 으로 조용히 표시)
 *        supabase/20261025_1800_edu_infant.sql (유아세례 과정·증명서)
 *  · 교회행정 > 증명서 발급(cert.html, 목회자만 — 2026-10-25): WPCEduAdmin.page(root, ctx) — 강의를 듣지 않은 성도도
 *    교적에서 골라 같은 양식의 증명서를 발급하고 그 성도의 자료실(member_files)에 넣는다. 강의실 이수 기록이 있으면 저절로 잇는다.
 *    서버: supabase/20261025_2000_edu_cert_pastor.sql (edu_is_pastor · 목회자만 발급)
 */
console.log('[edu-admin.js] v20270102qm1');

(function () {
  if (window.WPCEduAdmin) return;
  var COURSE = { learn: '학습', baptism: '세례(입교)', infant: '유아세례' };
  var KIND0 = { learn: '학습', baptism: '세례', infant: '유아세례' };   // 과정 → 증명서 종류(처음 고른 값)
  var KIND_BY_GRADE = { '': '학습', '원입': '학습', '학습': '세례', '유아세례': '입교' };   // 교적 신급 → 다음에 받을 것(증명서 직접 발급 때 처음 고른 값)
  var COURSE_OF_KIND = { '학습': 'learn', '세례': 'baptism', '입교': 'baptism' };   // 증명서 종류 → 강의실 과정(이수 기록 잇기)
  function certTitle(k) { return k === '유아세례' ? '유아세례 증명서' : k + '교인 증명서'; }
  // 과정의 단계 수 = 장 + 서약 문답
  function stepsOf(c) { var C = window.WPC_CATECHISM; return C && C.courses[c] ? C.courses[c].chapters.length + 1 : (c === 'learn' ? 11 : c === 'infant' ? 6 : 12); }
  var CH = (window.WPC_CATECHISM && window.WPC_CATECHISM.church) || { name: '운평장로교회', pastor: '김동석' };
  var X = null;   // ctx
  var D = { results: [], certs: [], prog: [], ready: null };
  var GJ = null;  // 교적 [{id,name,key,birth,grade,bap,role,group}]

  function esc(s) { return X.esc(s); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dday(s) { if (!s) return ''; var d = new Date(s); return isNaN(d) ? '' : d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()); }
  function d10(v) { return String(v || '').slice(0, 10); }
  function birthOfKey(k) { var b = String(k || '').split('|')[1] || ''; return /^\d{8}$/.test(b) ? b.slice(0, 4) + '-' + b.slice(4, 6) + '-' + b.slice(6, 8) : ''; }
  function notReady(e) { return /42P01|42883|PGRST20[0-9]|does not exist|schema cache|Could not find/i.test((e && e.message) || ''); }
  function certOf(r) { return D.certs.filter(function (c) { return c.result_id === r.id && !c.voided_at; })[0] || null; }
  function passed() { return D.results.filter(function (r) { return r.passed; }); }

  function load() {
    return Promise.all([
      X.api('GET', 'edu_exam_results?select=id,user_id,course,member_key,member_name,score,correct,total,passed,created_at&order=created_at.desc&limit=2000'),
      X.api('GET', 'edu_certificates?select=*&order=created_at.desc&limit=2000'),
      X.api('POST', 'rpc/edu_admin_progress', {}).catch(function () { return []; })
    ]).then(function (res) {
      D.results = res[0] || []; D.certs = res[1] || []; D.prog = Array.isArray(res[2]) ? res[2] : []; D.ready = true;
    }, function (e) { D.ready = notReady(e) ? false : null; throw e; });
  }
  function loadGJ() {
    if (GJ) return Promise.resolve(GJ);
    if (!window.WPF) return Promise.resolve([]);
    return WPF.call('listGyojeok').then(function (r) {
      GJ = (r.members || []).filter(function (m) { return m['이름']; }).map(function (m) {
        return { id: m['교적ID'], name: m['이름'], key: m['매칭키'] || '', birth: String(m['생년월일'] || '').slice(0, 10), grade: m['신급'] || '', bap: String(m['세례일'] || '').slice(0, 10), learn: String(m['학습일'] || '').slice(0, 10), role: m['직책'] || '', group: m['그룹'] || m['소속그룹'] || '', hasLearn: '학습일' in m };
      });
      return GJ;
    }).catch(function () { GJ = []; return GJ; });
  }
  function gjByKey(k) { if (!k || !GJ) return null; for (var i = 0; i < GJ.length; i++) if (GJ[i].key === k) return GJ[i]; return null; }

  /* ═════════════ 대시보드 ═════════════ */
  function dash(panel, ctx) {
    X = ctx;
    var box = panel.querySelector('#eduList');
    function setCard(numId, subId, n, sub) { var a = panel.querySelector('#' + numId), b = panel.querySelector('#' + subId); if (a) a.textContent = n; if (b) b.textContent = sub; }
    ['eduDoneCard', 'eduProgCard', 'eduCertCard'].forEach(function (id, i) { var c = panel.querySelector('#' + id); if (c) c.onclick = function () { openModal(['done', 'prog', 'cert'][i]); }; });
    var more = panel.querySelector('[data-edu-open]'); if (more) more.onclick = function () { openModal('done'); };
    dashQt(panel);
    dashQtMedia(panel);
    load().then(function () {
      var ps = passed(), nOf = function (c) { return ps.filter(function (r) { return r.course === c; }).length; }, nI = nOf('infant');
      var wait = ps.filter(function (r) { return !certOf(r); });
      var inprog = D.prog.filter(function (p) { return !p.passed; }), ready = inprog.filter(function (p) { return (p.done || []).length >= stepsOf(p.course); });
      var yr = String(new Date().getFullYear()), certsY = D.certs.filter(function (c) { return !c.voided_at && String(c.issued_on || '').slice(0, 4) === yr; });
      setCard('eduDoneNum', 'eduDoneSub', ps.length + '명', '학습 ' + nOf('learn') + ' · 세례(입교) ' + nOf('baptism') + (nI ? ' · 유아세례 ' + nI : '') + (wait.length ? ' · 증명서 대기 ' + wait.length : '') + ' · 눌러서 명단');
      setCard('eduProgNum', 'eduProgSub', inprog.length + '명', (ready.length ? '시험 볼 차례 ' + ready.length + '명 · ' : '') + '진도·응시 현황 · 눌러서 보기');
      setCard('eduCertNum', 'eduCertSub', certsY.length + '건', yr + '년 발급 · 전체 ' + D.certs.filter(function (c) { return !c.voided_at; }).length + '건 · 눌러서 대장');
      if (wait.length) X.note('edu', '강의실에서 <b>' + wait.length + '명</b>이 교육을 이수했습니다 — ' + esc(wait.slice(0, 3).map(function (r) { return r.member_name + '(' + COURSE[r.course] + ')'; }).join(', ')) + (wait.length > 3 ? ' 외' : '') + '. 당회 문답 뒤 증명서를 발급해 주십시오.', '이수자 보기', function () { openModal('done'); }, 'eduDoneCard');
      if (box) drawList(box, ps.slice(0, 8));
    }).catch(function (e) {
      var ready = D.ready === false;
      setCard('eduDoneNum', 'eduDoneSub', '–', ready ? '준비 중 — SQL 20261025_1600 실행 뒤 표시' : '불러오지 못했습니다');
      setCard('eduProgNum', 'eduProgSub', '–', ready ? '준비 중' : '불러오지 못했습니다');
      setCard('eduCertNum', 'eduCertSub', '–', ready ? '준비 중' : '불러오지 못했습니다');
      if (box) box.innerHTML = '<p style="color:#92918E;font-size:.86rem;margin:0">' + (ready ? '강의실 기록 표가 아직 없습니다. 마이그레이션 supabase/20261025_1600_edu_classroom.sql 을 실행하면 이수자가 여기에 나타납니다.' : '이수자 명단을 불러오지 못했습니다: ' + esc((e && e.message) || '')) + '</p>';
    });
  }
  // QT 학교 신청자(2026-12-27 담임목사 요청) — 카드를 누르면 신청자 표, 거기서 입금 확인 · 허락까지. 화면은 js/qt-school.js
  function dashQt(panel) {
    var card = panel.querySelector('#eduQtCard'), num = panel.querySelector('#eduQtNum'), sub = panel.querySelector('#eduQtSub');
    if (!card) return;
    X.api('GET', 'edu_records?select=id,title,cohort,edu_date&course_code=eq.qt&order=edu_date.desc').then(function (rows) {
      if (!rows || !rows.length) { num.textContent = '–'; sub.textContent = '개설된 기수가 없습니다'; return; }
      return X.api('POST', 'rpc/qts_admin_runs', {}).then(function (q) {
        if (!q || !q.ok) throw new Error('admin');
        var by = {}; q.runs.forEach(function (x) { by[x.id] = x; });
        var r = rows.filter(function (x) { return by[x.id] && by[x.id].applying; })[0] || rows[0], c = by[r.id] || {}, name = (r.title || 'QT 학교') + (r.cohort ? ' ' + r.cohort : '');
        num.textContent = ((c.pending || 0) + (c.active || 0)) + '명';
        sub.textContent = name + ' · ' + (c.applying ? '신청 받는 중' : c.active ? '수강 ' + c.active + '명' : '신청 받지 않음') + (c.active && c.rate != null ? ' · 평균 진도 ' + c.rate + '%' : '') + (c.pending ? ' · 허락 기다림 ' + c.pending : '') + (c.active ? ' · 눌러서 진도 보기' : ' · 눌러서 명단');
        card.onclick = function () { openQt(r.id); };
        X.note('qt', c.pending ? '<b>' + esc(name) + '</b> 수강신청 <b>' + c.pending + '명</b>이 허락을 기다립니다.' : '', '신청자 보기', card.onclick, 'eduQtCard');
      });
    }).catch(function () { num.textContent = '–'; sub.textContent = '불러오지 못했습니다'; });
  }
  function openQt(id) {
    var m = overlay(860);
    m.box.innerHTML = '<div style="text-align:right"><button class="btn btn-line" data-x="close" style="padding:3px 11px">닫기</button></div><div data-qt><p class="qt-loading">불러오는 중…</p></div>';
    m.box.querySelector('[data-x="close"]').onclick = m.close;
    if (!document.getElementById('crCss')) { var l = document.createElement('link'); l.id = 'crCss'; l.rel = 'stylesheet'; l.href = 'css/classroom.css?v=20261228qt10'; document.head.appendChild(l); }
    var root = m.box.querySelector('[data-qt]');
    function open() {
      if (!window.WPCQtSchool) { root.textContent = '화면을 불러오지 못했습니다. 새로 고쳐 주십시오.'; return; }
      window.WPCQtSchool.people(id, { root: root, api: X.api, esc: X.esc, sess: X.sess, notReady: notReady, rpc: function (n, a) { return X.api('POST', 'rpc/' + n, a || {}); } });
    }
    if (window.WPCQtSchool) return open();
    var s = document.createElement('script'); s.src = 'js/qt-school.js?v=20270103qt16'; s.onload = open; s.onerror = open; document.body.appendChild(s);
  }
  // QT 학교 영상(2027-01-02 담임목사 요청) — '미디어 · 관리'의 카드. 강의실에 올린 강의 영상과 교재 · 과제지를 대시보드에서 바로 본다
  //   목록은 강의실과 같은 rpc qts_state(관리자에게는 공개 전 강의도 온다). 올리기 · 공개는 강의실의 '강의 올리기'(classroom.html#qt/manage)에서 한다
  function dashQtMedia(panel) {
    var card = panel.querySelector('#qtsMediaCard'), num = panel.querySelector('#qtsMediaNum'), sub = panel.querySelector('#qtsMediaSub');
    if (!card) return;
    function count() {
      return X.api('POST', 'rpc/qts_state', {}).then(function (q) {
        if (!q || !q.ok) throw new Error((q && q.error) || '');
        if (!q.admin) { num.textContent = '–'; sub.textContent = '관리자만 볼 수 있습니다'; return null; }
        var v = q.lessons.filter(function (l) { return l.key; }), on = v.filter(function (l) { return l.published; }).length;
        num.textContent = v.length + '편';
        sub.textContent = (!v.length ? '올린 영상이 없습니다' : on === v.length ? '모두 공개 중' : on ? '공개 ' + on + ' · 공개 전 ' + (v.length - on) : '모두 공개 전') + ' · 자료 ' + q.files.length + '개 · 눌러서 보기';
        return q;
      });
    }
    card.onclick = function () { openQtMedia(count); };
    count().catch(function () { num.textContent = '–'; sub.textContent = '불러오지 못했습니다'; });
  }
  function openQtMedia(get) {
    var m = overlay(820);
    m.box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px"><h3 style="margin:0;color:var(--accent,#111111)">QT 학교 영상</h3>' +
      '<div style="display:flex;gap:6px"><a class="btn btn-line" href="classroom.html#qt/manage" target="_blank" rel="noopener" style="padding:3px 11px">올리기 · 공개</a><button type="button" class="btn btn-line" data-x="close" style="padding:3px 11px">닫기</button></div></div>' +
      '<div data-play hidden style="position:sticky;top:0;background:#fff;padding-bottom:10px;z-index:1"><video controls playsinline style="display:block;width:100%;max-height:46vh;background:#000"></video><b data-now style="display:block;margin-top:8px;font-size:.9rem"></b></div>' +
      '<p data-msg role="status" style="margin:0;font-size:.84rem;color:#A33A2A"></p><div data-list><p class="qt-loading">불러오는 중…</p></div>';
    var $ = function (s) { return m.box.querySelector(s); }, video = $('video'), msg = $('[data-msg]'), list = $('[data-list]'), seq = 0;
    $('[data-x="close"]').onclick = m.close;
    // 창이 어떻게 닫히든(닫기 · 바깥 · 뒤로 가기) 소리가 남지 않게
    new MutationObserver(function (_, o) { if (!m.ov.isConnected) { o.disconnect(); seq++; video.pause(); video.removeAttribute('src'); } }).observe(document.body, { childList: true });
    function sign(key) {      // 지키는 폴더의 파일 — 6시간짜리 서명 주소로 연다
      var u = String(window.R2_UPLOAD_URL || '').replace(/\/$/, '') + '/f/' + key.split('/').map(encodeURIComponent).join('/');
      return window.ChurchUpload.signUrls([u]).then(function (r) { if (!r[u] || r[u] === u) throw new Error('sign'); return r[u]; });
    }
    function bad() { msg.textContent = '파일을 열지 못했습니다. 잠시 뒤 다시 눌러 주십시오.'; }
    function row(title, small, btn) {
      return '<div style="display:flex;align-items:center;gap:10px;padding:8px 2px;border-bottom:1px solid #EFEEEB"><span style="flex:1;min-width:0;font-size:.9rem">' + esc(title) + '<small style="display:block;color:#73726F">' + esc(small) + '</small></span>' + btn + '</div>';
    }
    function head(t) { return '<h4 style="margin:18px 0 4px;font-size:.88rem">' + t + '</h4>'; }
    var CLS = 'class="btn btn-line" style="padding:3px 12px;white-space:nowrap"';
    get().then(function (q) {
      if (!q) { list.textContent = '관리자만 볼 수 있습니다.'; return; }
      var h = '', wk = 0;
      q.lessons.forEach(function (l) {
        var w = Math.floor((l.no - 1) / 7) + 1;
        if (w !== wk) { wk = w; h += head(w + '주'); }
        h += row(l.no + '강 ' + (l.title || ''), l.key ? (l.published ? '공개 중' : '공개 전') : '영상 없음', l.key ? '<button type="button" ' + CLS + ' data-no="' + l.no + '">보기</button>' : '');
      });
      if (q.files.length) h += head('교재 · 과제지') + q.files.map(function (f) {
        // 교재는 강의실의 교재 보기로(내려받기 없음), 과제지는 PDF 로 연다
        var book = /^qts_books\//.test(f.key || '');
        return row(f.title, f.published ? '공개 중' : '공개 전', book ? '<a ' + CLS + ' href="classroom.html#qt/book" target="_blank" rel="noopener">보기</a>' : f.key ? '<button type="button" ' + CLS + ' data-file="' + f.id + '">보기</button>' : '');
      }).join('');
      list.innerHTML = h || '<p style="color:#73726F;font-size:.88rem">아직 올린 영상이 없습니다.</p>';
      Array.prototype.forEach.call(list.querySelectorAll('[data-no]'), function (b) {
        b.onclick = function () {
          var l = q.lessons.filter(function (x) { return x.no === +b.dataset.no; })[0], s = ++seq;
          msg.textContent = '';
          sign(l.key).then(function (u) {
            if (s !== seq) return;
            $('[data-play]').hidden = false; $('[data-now]').textContent = l.no + '강 ' + (l.title || '');
            video.onerror = bad; video.src = u; m.ov.scrollTop = 0;
            var p = video.play(); if (p && p.catch) p.catch(function () { });      // 막히면 재생 단추가 그대로 보인다
          }).catch(function () { if (s === seq) bad(); });
        };
      });
      Array.prototype.forEach.call(list.querySelectorAll('[data-file]'), function (b) {
        b.onclick = function () {      // 새 창은 누른 순간에 먼저 연다(막히지 않게)
          var f = q.files.filter(function (x) { return String(x.id) === b.dataset.file; })[0], w = window.open('', '_blank');
          msg.textContent = '';
          sign(f.key).then(function (u) { if (w) w.location.href = u; else location.href = u; }).catch(function () { if (w) w.close(); bad(); });
        };
      });
    }).catch(function () { list.textContent = '목록을 불러오지 못했습니다. 잠시 뒤 다시 열어 주십시오.'; });
  }
  // 이수자 표(대시보드·창 공용)
  function drawList(box, rows, redraw) {
    if (!rows.length) { box.innerHTML = '<p style="color:#92918E;font-size:.86rem;margin:0">아직 이수자가 없습니다. 성도들이 <a href="classroom.html" target="_blank" rel="noopener" style="text-decoration:underline">강의실</a>에서 과정을 마치면 여기에 나타납니다.</p>'; return; }
    box.innerHTML = '<div style="overflow:auto"><table class="dsh-tbl edu-tbl"><tbody>' + rows.map(function (r) {
      var c = certOf(r);
      return '<tr><td class="d">' + esc(dday(r.created_at)) + '</td>' +
        '<td class="edu-s" style="white-space:nowrap;width:1%"><span class="dsh-chip">' + esc(COURSE[r.course] || r.course) + '</span></td>' +
        '<td class="t">' + esc(r.member_name) + (r.member_key ? '' : ' <span class="dsh-chip" style="border-color:#C5C4C1;color:#A33A2A">교적 미연결</span>') + '</td>' +
        '<td class="edu-n">' + esc(r.score) + '점</td>' +
        '<td class="edu-act"><a class="dn-btn" style="margin:0" href="edu-print.html?sheet=' + r.id + '" target="_blank" rel="noopener">시험지 PDF</a>' +
        (r.member_key ? '' : '<button type="button" class="dn-btn" style="margin:0" data-link="' + r.id + '">교적 연결</button>') +
        (c ? '<a class="dn-btn" style="margin:0;background:#111111;color:#fff;border-color:#111111" href="edu-print.html?cert=' + c.id + '" target="_blank" rel="noopener">증명서 ' + esc(c.cert_no) + '</a>'
          : '<button type="button" class="dn-btn" style="margin:0" data-issue="' + r.id + '">증명서 발급</button>') +
        '</td></tr>';
    }).join('') + '</tbody></table></div>';
    bindRowActions(box, redraw || function () { drawList(box, rows); });
  }
  function bindRowActions(box, redraw) {
    Array.prototype.forEach.call(box.querySelectorAll('[data-issue]'), function (b) { b.onclick = function () { var r = D.results.filter(function (x) { return String(x.id) === b.dataset.issue; })[0]; issueDialog(r, null, redraw); }; });
    Array.prototype.forEach.call(box.querySelectorAll('[data-link]'), function (b) { b.onclick = function () { var r = D.results.filter(function (x) { return String(x.id) === b.dataset.link; })[0]; linkDialog(r, redraw); }; });
  }

  /* ═════════════ 창: 이수자 / 수강 현황 / 증명서 대장 ═════════════ */
  function overlay(maxw) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(23,17,12,.5);z-index:9700;display:flex;align-items:flex-start;justify-content:center;padding:24px 14px;overflow:auto';
    ov.innerHTML = '<div class="edu-box" style="background:#fff;border-radius:2px;max-width:' + (maxw || 1000) + 'px;width:100%;padding:20px 22px;box-shadow:0 24px 60px rgba(0,0,0,.3)"></div>';
    document.body.appendChild(ov);
    var close = X.pushBackClose(function () { ov.remove(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    return { ov: ov, box: ov.querySelector('.edu-box'), close: close };
  }
  function openModal(tab) {
    var m = overlay(1040), cur = tab || 'done';
    function head() {
      return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px"><h3 style="margin:0;color:var(--accent,#111111)">🎓 강의실 — 학습·세례(입교)·유아세례 교육</h3>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><a class="btn btn-line" href="classroom.html" target="_blank" rel="noopener" style="padding:3px 11px">강의실 열기 ↗</a><button class="btn btn-line" data-x="reload" style="padding:3px 11px">새로고침</button><button class="btn btn-line" data-x="close" style="padding:3px 11px">닫기</button></div></div>' +
        '<p style="margin:0 0 10px;font-size:.78rem;color:#A7A6A3;line-height:1.55">이수 = 강의실에서 모든 장을 공부하고 이수 시험(20문항)에서 70점 이상. 이수 기록은 교적 매칭키와 함께 저장되어 교적 상세·자료실(출석/이수)에도 보입니다. 당회 문답과 예식을 마치면 <b>증명서 발급</b>을 눌러 번호를 매겨 인쇄합니다.</p>' +
        '<div class="fin-tabs" style="margin:8px 0 14px">' + [['done', '이수자'], ['prog', '수강 현황'], ['tries', '응시 기록'], ['cert', '증명서 대장']].map(function (t) { return '<button type="button" data-tab="' + t[0] + '" class="' + (t[0] === cur ? 'active' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><div id="eduBody"></div>';
    }
    function draw() {
      m.box.innerHTML = head();
      m.box.querySelector('[data-x="close"]').onclick = m.close;
      m.box.querySelector('[data-x="reload"]').onclick = function () { body.innerHTML = '<p class="qt-loading">불러오는 중…</p>'; load().then(draw, function (e) { body.innerHTML = '<p style="color:#A33A2A">' + esc(e.message) + '</p>'; }); };
      Array.prototype.forEach.call(m.box.querySelectorAll('[data-tab]'), function (b) { b.onclick = function () { cur = b.dataset.tab; draw(); }; });
      var body = m.box.querySelector('#eduBody');
      if (D.ready !== true) { body.innerHTML = '<p style="color:#92918E">강의실 기록 표가 아직 없습니다. supabase/20261025_1600_edu_classroom.sql 을 실행해 주십시오.</p>'; return; }
      if (cur === 'done') drawDone(body, draw);
      else if (cur === 'prog') drawProg(body);
      else if (cur === 'tries') drawTries(body);
      else drawCerts(body, draw);
    }
    if (D.ready === true) draw(); else { m.box.innerHTML = '<p class="qt-loading">불러오는 중…</p>'; load().then(draw, draw); }
  }
  function drawDone(body, redraw) {
    var ps = passed(), q = '';
    body.innerHTML = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><input id="eduQ" placeholder="이름 검색" style="flex:1;min-width:160px;padding:7px 10px;border:1px solid #DAD9D6;border-radius:3px;font:inherit">' +
      '<span style="font-size:.84rem;color:#73726F">이수 ' + ps.length + '명 · 응시 ' + D.results.length + '회</span></div><div id="eduDoneList"></div>';
    var list = body.querySelector('#eduDoneList');
    function paint() { var v = q.trim(); drawList(list, ps.filter(function (r) { return !v || String(r.member_name).indexOf(v) >= 0; }), redraw); }
    body.querySelector('#eduQ').oninput = function () { q = this.value; paint(); };
    paint();
  }
  function drawProg(body) {
    var tot = stepsOf;
    if (!D.prog.length) { body.innerHTML = '<p style="color:#92918E">아직 강의실을 연 성도가 없습니다.</p>'; return; }
    body.innerHTML = '<div style="overflow:auto"><table class="fin-table"><thead><tr><th>이름</th><th>과정</th><th>진도</th><th class="num">응시</th><th class="num">최고점</th><th>상태</th><th>마지막 공부</th></tr></thead><tbody>' +
      D.prog.map(function (p) {
        var n = (p.done || []).length, t = tot(p.course), st = p.passed ? '<span class="fin-pill" style="background:#111111;color:#fff">이수</span>' : n >= t ? '<span class="fin-pill" style="background:#FBEDE4;color:#62615E">시험 볼 차례</span>' : '<span class="fin-pill">공부 중</span>';
        return '<tr><td><b>' + esc(p.name) + '</b>' + (p.member_key ? '' : ' <small style="color:#A33A2A">교적 미연결</small>') + '</td><td>' + esc(COURSE[p.course] || p.course) + '</td>' +
          '<td><div style="display:flex;align-items:center;gap:8px;min-width:150px"><div class="dsh-bar" style="height:8px"><i style="width:' + Math.round(n / t * 100) + '%"></i></div><span style="font-size:.8rem;white-space:nowrap">' + n + '/' + t + '</span></div></td>' +
          '<td class="num">' + (p.tries || 0) + '</td><td class="num">' + (p.best == null ? '–' : p.best + '점') + '</td><td>' + st + '</td><td style="white-space:nowrap">' + esc(dday(p.updated_at)) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  // 응시 기록(2026-10-26 담임목사 "재시험 … 기존 기록은 삭제되지 않습니다"): 통과·미달 모든 회차 — 회차마다 시험지 PDF
  function drawTries(body) {
    var all = D.results.slice().sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); }), nth = {}, cnt = {};
    all.forEach(function (r) { var k = (r.user_id || r.member_key || r.member_name) + '|' + r.course; cnt[k] = (cnt[k] || 0) + 1; nth[r.id] = cnt[k]; });
    var q = '', only = '';
    body.innerHTML = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><input id="eduTq" placeholder="이름 검색" style="flex:1;min-width:160px;padding:7px 10px;border:1px solid #DAD9D6;border-radius:3px;font:inherit">' +
      '<select id="eduTf" style="padding:7px 10px;border:1px solid #DAD9D6;border-radius:3px;font:inherit"><option value="">통과·미달 모두</option><option value="fail">미달(재시험 대상)</option><option value="pass">통과</option></select>' +
      '<span style="font-size:.84rem;color:#73726F">응시 ' + D.results.length + '회 · 미달 ' + D.results.filter(function (r) { return !r.passed; }).length + '회 — 미달한 분은 강의실에서 재시험을 볼 수 있고, 지난 기록은 지우지 않습니다</span></div><div id="eduTl"></div>';
    var box = body.querySelector('#eduTl');
    function paint() {
      var v = q.trim(), rows = D.results.filter(function (r) { return (!v || String(r.member_name).indexOf(v) >= 0) && (!only || (only === 'pass') === !!r.passed); });
      box.innerHTML = rows.length ? '<div style="overflow:auto"><table class="fin-table"><thead><tr><th>응시일</th><th>이름</th><th>과정</th><th class="num">회차</th><th class="num">점수</th><th>결과</th><th></th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td style="white-space:nowrap">' + esc(dday(r.created_at)) + '</td><td><b>' + esc(r.member_name) + '</b>' + (r.member_key ? '' : ' <small style="color:#A33A2A">교적 미연결</small>') + '</td>' +
            '<td>' + esc(COURSE[r.course] || r.course) + '</td><td class="num">' + (nth[r.id] || 1) + '회</td><td class="num">' + esc(r.score) + '점</td>' +
            '<td>' + (r.passed ? '<span class="fin-pill" style="background:#111111;color:#fff">통과</span>' : '<span class="fin-pill" style="background:#FBEDE4;color:#A33A2A">미달</span>') + '</td>' +
            '<td style="text-align:right"><a class="btn btn-line" href="edu-print.html?sheet=' + r.id + '" target="_blank" rel="noopener" style="padding:3px 10px;font-size:.8rem">시험지 PDF</a></td></tr>';
        }).join('') + '</tbody></table></div>' : '<p style="color:#92918E">응시 기록이 없습니다.</p>';
    }
    body.querySelector('#eduTq').oninput = function () { q = this.value; paint(); };
    body.querySelector('#eduTf').onchange = function () { only = this.value; paint(); };
    paint();
  }
  /* ── 도장 설정: 교회 직인('회' 자에 반쯤 걸침) · 당회장 인('(인)' 자리) ──
       두 도장 모두 저장소(공개)에 넣지 않는다. 교회 파일 서버(R2)에 올려 주소만 app_settings 에 둔다(관리자·재정권한자만 읽음).
         교회 직인 'edu_img_church_seal' — 없으면 재정 설정에 올린 직인('rcp_img_seal')을 쓴다
         당회장 인 'edu_img_pastor_seal'
       (2026-11-24: 교회 직인도 당회장 인과 같은 방식으로 바꿈)
       흰 바탕 사진도 올릴 수 있게 밝은 바탕을 투명하게 바꾼 PNG 로 올린다 */
  var SEALS = [
    { id: 'cs', key: 'edu_img_church_seal', alt: 'rcp_img_seal', file: 'church-seal.png', label: '교회 직인',
      desc: function () { return '‘' + esc(CH.name || '운평장로교회') + '’ 의 끝 글자 ‘회’ 에 반쯤 걸쳐 찍힙니다.'; },
      gone: function (st) { return st.rcp_img_seal ? '재정 설정에 올린 직인을 대신 씁니다' : '증명서에 직인이 찍히지 않습니다'; } },
    { id: 'ps', key: 'edu_img_pastor_seal', file: 'pastor-seal.png', label: '당회장 인',
      desc: function () { return '‘담임목사 ' + esc(CH.pastor || '') + ' (인)’ 자리에 찍힙니다.'; },
      gone: function () { return '증명서에는 ‘(인)’ 만 남습니다'; } }
  ];
  function sealsHTML() {
    return '<div style="display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start;border:1px solid #DFDEDB;border-radius:4px;padding:12px 14px;background:#FDFCF9;margin-bottom:12px">' +
      SEALS.map(function (s) {
        return '<div data-seal="' + s.id + '" style="display:flex;gap:10px;align-items:center;min-width:280px;flex:1"><span class="sl-prev" style="width:58px;height:58px;display:inline-flex;align-items:center;justify-content:center;border:1px dashed #D5D4D1;border-radius:4px;font-size:.72rem;color:#A7A6A3;flex:none">불러오는 중</span>' +
          '<div style="font-size:.8rem;color:#646360;line-height:1.55"><b style="color:#111111">' + s.label + '</b><br>' + s.desc() + ' 흰 바탕 사진도 됩니다(바탕을 투명하게 바꿔 저장).' +
          '<div style="display:flex;gap:6px;align-items:center;margin-top:6px;flex-wrap:wrap"><input type="file" class="sl-file" accept="image/*" hidden><button type="button" class="btn btn-line sl-up" style="padding:3px 11px;font-size:.78rem">도장 이미지 올리기</button>' +
          '<button type="button" class="btn btn-line sl-del" style="padding:3px 11px;font-size:.78rem;color:#A33A2A" hidden>지우기</button><span class="sl-msg" style="font-size:.78rem"></span></div></div></div>';
      }).join('') + '</div>';
  }
  // 밝은 바탕(흰색·누런 종이)을 투명하게 — 붉은 인주만 남긴다. 최대 600px PNG
  function sealToPng(file, name) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 600 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h);
        var d = g.getImageData(0, 0, w, h), px = d.data;
        for (var i = 0; i < px.length; i += 4) {
          var r = px[i], gg = px[i + 1], b = px[i + 2], light = Math.min(r, gg, b);
          if (light > 200) px[i + 3] = 0;                                   // 거의 흰 바탕 → 투명
          else if (light > 150) px[i + 3] = Math.round(px[i + 3] * (200 - light) / 50);   // 가장자리는 부드럽게
        }
        g.putImageData(d, 0, 0);
        URL.revokeObjectURL(url);
        cv.toBlob(function (blob) { blob ? resolve(new File([blob], name || 'seal.png', { type: 'image/png' })) : reject(new Error('이미지를 바꾸지 못했습니다')); }, 'image/png');
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('이미지를 읽지 못했습니다')); };
      img.src = url;
    });
  }
  function bindSeals(body) {
    var boxes = SEALS.map(function (s) {
      var el = body.querySelector('[data-seal="' + s.id + '"]');
      return { s: s, prev: el.querySelector('.sl-prev'), msg: el.querySelector('.sl-msg'), fi: el.querySelector('.sl-file'), up: el.querySelector('.sl-up'), del: el.querySelector('.sl-del') };
    });
    if (!window.WPF) { boxes.forEach(function (b) { b.prev.textContent = '–'; b.msg.style.color = '#A33A2A'; b.msg.textContent = '설정 저장소를 쓸 수 없습니다'; }); return; }
    function bind(b, st) {
      var s = b.s;
      function say(ok, t) { b.msg.style.color = ok ? 'green' : '#A33A2A'; b.msg.textContent = t; }
      function show() {
        var own = st[s.key] || '', alt = (s.alt && st[s.alt]) || '', u = own || alt;
        b.prev.innerHTML = u ? '<img src="' + esc(u) + '" alt="' + s.label + '" style="width:56px;height:56px;object-fit:contain">' : '미등록';
        b.del.hidden = !own;
        b.msg.style.color = '#898885'; b.msg.textContent = (!own && alt) ? '재정 설정에 올린 직인을 쓰고 있습니다' : '';
      }
      show();
      b.up.onclick = function () { b.fi.click(); };
      b.fi.onchange = function () {
        var f = b.fi.files && b.fi.files[0]; b.fi.value = '';
        if (!f) return;
        if (!(window.ChurchUpload && ChurchUpload.isReady())) { say(false, '업로드 서버가 설정되지 않았습니다'); return; }
        b.msg.style.color = '#898885'; b.msg.textContent = '올리는 중…';
        sealToPng(f, s.file).then(function (png) { return ChurchUpload.upload(png, { folder: 'church/seal', compress: false }); })
          .then(function (res) { return WPF.call('setSetting', { key: s.key, value: res.url }).then(function () { st[s.key] = res.url; show(); say(true, '✓ 저장했습니다. 이제 증명서에 찍힙니다.'); }); })
          .catch(function (e) { say(false, '실패: ' + (e.message || e)); });
      };
      b.del.onclick = function () {
        if (!confirm(s.label + ' 이미지를 지울까요? (' + s.gone(st) + ')')) return;
        WPF.call('setSetting', { key: s.key, value: '' }).then(function () { st[s.key] = ''; show(); if (!b.msg.textContent) say(true, '지웠습니다'); }, function (e) { say(false, '실패: ' + e.message); });
      };
    }
    WPF.call('getSettings').then(function (r) { return (r && r.settings) || {}; }, function () { return {}; })
      .then(function (st) { boxes.forEach(function (b) { bind(b, st); }); });
  }
  function drawCerts(body, redraw) {
    body.innerHTML = sealsHTML() + '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><button type="button" class="btn btn-solid" id="eduNewCert" style="padding:7px 14px">＋ 증명서 직접 발급</button>' +
      '<span style="font-size:.8rem;color:#898885">강의실 밖에서 문답한 성도도 교적에서 골라 발급할 수 있습니다. 발급하면 자료실(성도별 자료)에도 들어갑니다.</span></div>' +
      (D.certs.length ? '<div style="overflow:auto"><table class="fin-table"><thead><tr><th>번호</th><th>종류</th><th>이름</th><th>문답일</th><th>예식일</th><th>집례</th><th>발급일</th><th></th></tr></thead><tbody>' +
        D.certs.map(function (c) {
          var off = !!c.voided_at;
          return '<tr style="' + (off ? 'opacity:.5;text-decoration:line-through' : '') + '"><td style="white-space:nowrap"><b>' + esc(c.cert_no) + '</b></td><td>' + esc(c.kind) + '</td><td>' + esc(c.member_name) + (c.parents ? '<br><small style="color:#898885">부모 ' + esc(c.parents) + '</small>' : '') + '</td><td>' + esc(d10(c.qa_date)) + '</td><td>' + esc(d10(c.rite_date)) + '</td><td>' + esc(c.officiant || '') + '</td><td style="white-space:nowrap">' + esc(d10(c.issued_on)) + '</td>' +
            '<td style="text-align:right;white-space:nowrap;text-decoration:none"><a class="btn btn-line" href="edu-print.html?cert=' + c.id + '" target="_blank" rel="noopener" style="padding:3px 10px;font-size:.8rem">보기·인쇄</a>' +
            (off ? '' : ' <button type="button" class="btn btn-line" data-void="' + c.id + '" style="padding:3px 10px;font-size:.8rem;color:#A33A2A">취소</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p style="color:#92918E">아직 발급한 증명서가 없습니다.</p>');
    body.querySelector('#eduNewCert').onclick = function () { issueDialog(null, null, redraw); };
    bindSeals(body);
    Array.prototype.forEach.call(body.querySelectorAll('[data-void]'), function (b) {
      b.onclick = function () {
        var c = D.certs.filter(function (x) { return String(x.id) === b.dataset.void; })[0];
        if (!c || !confirm(c.cert_no + ' ' + c.member_name + ' ' + certTitle(c.kind) + '를 취소로 표시할까요?\n(지우지 않고 ‘취소’ 표시만 남습니다. 번호는 다시 쓰지 않습니다.)')) return;
        X.api('PATCH', 'edu_certificates?id=eq.' + c.id, { voided_at: new Date().toISOString() }, 'return=minimal')
          .then(function () { c.voided_at = new Date().toISOString(); redraw(); }, function (e) { alert('취소하지 못했습니다: ' + e.message); });
      };
    });
  }

  /* ═════════════ 교적에서 고르기(이름 검색) ═════════════ */
  function memberPicker(inp, hint, onPick) {
    var field = inp.parentNode, pop = null;
    field.style.position = 'relative';
    inp.setAttribute('autocomplete', 'off');
    function close() { if (pop) { pop.remove(); pop = null; } }
    inp.addEventListener('input', function () {
      onPick(null); close();
      var v = inp.value.trim(); if (!v || !GJ || !GJ.length) return;
      var hits = GJ.filter(function (m) { return m.name.indexOf(v) >= 0; }).slice(0, 8);
      if (!hits.length) return;
      pop = document.createElement('div'); pop.className = 'fin-sugg';
      hits.forEach(function (m) {
        var d = document.createElement('div');
        d.innerHTML = esc(m.name) + ' <span style="color:#A7A6A3;font-size:.78rem">' + esc([m.birth, m.grade, m.role, m.group].filter(Boolean).join(' · ')) + '</span>';
        d.onmousedown = function (e) { e.preventDefault(); inp.value = m.name; close(); onPick(m); };
        pop.appendChild(d);
      });
      field.appendChild(pop);
    });
    inp.addEventListener('blur', function () { setTimeout(close, 150); });
  }
  function linkDialog(r, done) {
    if (!r) return;
    var m = overlay(460);
    m.box.innerHTML = '<h3 style="margin:0 0 6px;color:var(--accent,#111111)">교적 연결 — ' + esc(r.member_name) + '</h3>' +
      '<p style="margin:0 0 12px;font-size:.82rem;color:#898885;line-height:1.55">이 분의 계정이 아직 교적과 연결되지 않아 이수 기록에 교적 매칭키가 없습니다. 교적에서 같은 분을 골라 주십시오.</p>' +
      '<div class="af-field"><label>교적에서 찾기</label><input id="eduLinkQ" value="' + esc(r.member_name) + '" placeholder="이름"></div><div id="eduLinkHint" style="font-size:.8rem;margin-top:6px;min-height:1.2em;color:#A7A6A3">교적을 불러오는 중…</div>' +
      '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn btn-solid" id="eduLinkGo" disabled style="padding:8px 18px">연결</button><button class="btn btn-line" id="eduLinkX" style="padding:8px 14px">닫기</button><span id="eduLinkMsg" style="font-size:.84rem;align-self:center"></span></div>';
    var pick = null, inp = m.box.querySelector('#eduLinkQ'), hint = m.box.querySelector('#eduLinkHint'), go = m.box.querySelector('#eduLinkGo');
    m.box.querySelector('#eduLinkX').onclick = m.close;
    loadGJ().then(function () {
      hint.textContent = GJ.length ? '이름을 입력해 목록에서 고르십시오.' : '교적을 불러오지 못했습니다(교적관리 권한 필요).';
      memberPicker(inp, hint, function (mm) { pick = mm; go.disabled = !mm; hint.style.color = mm ? '#111111' : '#A7A6A3'; hint.innerHTML = mm ? '🔗 ' + esc(mm.name) + ' · ' + esc(mm.key) : '목록에서 고르십시오.'; });
      inp.dispatchEvent(new Event('input'));
    });
    go.onclick = function () {
      if (!pick) return;
      go.disabled = true;
      var body = { member_key: pick.key, member_name: pick.name };
      X.api('PATCH', 'edu_exam_results?id=eq.' + r.id, body, 'return=minimal')
        .then(function () { return X.api('PATCH', 'member_files?file_url=eq.' + encodeURIComponent('edu-print.html?sheet=' + r.id), body, 'return=minimal').catch(function () { }); })
        .then(function () { r.member_key = pick.key; r.member_name = pick.name; m.close(); if (done) done(); },
          function (e) { go.disabled = false; var g = m.box.querySelector('#eduLinkMsg'); g.style.color = '#A33A2A'; g.textContent = '실패: ' + e.message; });
    };
  }

  /* ═════════════ 증명서 발급 ═════════════ */
  function issueDialog(r, kindPreset, done) {
    var m = overlay(620);
    var kind0 = r ? (KIND0[r.course] || '세례') : (kindPreset || '학습'), infant0 = kind0 === '유아세례', kindTouched = !!(r || kindPreset);
    m.box.innerHTML = '<h3 style="margin:0 0 4px;color:var(--accent,#111111)">교인 증명서 발급</h3>' +
      '<p style="margin:0 0 12px;font-size:.8rem;color:#898885;line-height:1.55">' + (r ? esc(r.member_name) + ' · 강의실 ' + esc(COURSE[r.course]) + ' 과정 이수 ' + esc(dday(r.created_at)) + ' (' + esc(r.score) + '점)' + (infant0 ? ' — 유아세례 증명서는 <b>자녀 이름</b>으로 발급합니다. 교적에서 자녀를 고르십시오.' : '') : '강의실 시험과 상관없이 교적에서 골라 발급합니다.') +
      ' 번호는 해마다 종류별로 매겨집니다(예: ' + new Date().getFullYear() + '-학-001).</p>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div class="af-field"><label>종류</label><select id="ci_kind">' + ['학습', '세례', '입교', '유아세례'].map(function (k) { return '<option' + (k === kind0 ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div>' +
      '<div class="af-field"><label id="ci_name_l">성명</label><input id="ci_name" value="' + esc(r && !infant0 ? r.member_name : '') + '" placeholder="교적에서 이름 검색"></div>' +
      '<div class="af-field"><label>생년월일</label><input type="date" id="ci_birth" value="' + esc(r && !infant0 ? birthOfKey(r.member_key) : '') + '"></div>' +
      '<div class="af-field" id="ci_par_w" style="grid-column:1/-1' + (infant0 ? '' : ';display:none') + '"><label>부모(보호자) 이름</label><input id="ci_par" value="' + esc(r && infant0 ? r.member_name : '') + '" placeholder="예: 홍길동 · 김영희"></div>' +
      '<div class="af-field"><label>문답받은 날</label><input type="date" id="ci_qa"></div>' +
      '<div class="af-field"><label id="ci_rite_l">학습받은 날</label><input type="date" id="ci_rite"></div>' +
      '<div class="af-field"><label>집례 목사</label><input id="ci_off" value="' + esc((CH.pastor || '') + ' 목사') + '"></div>' +
      '<div class="af-field"><label>받은 곳(교회)</label><input id="ci_church" value="' + esc(CH.name || '운평장로교회') + '"></div>' +
      '<div class="af-field"><label>발급일</label><input type="date" id="ci_on" value="' + today() + '"></div>' +
      '<div class="af-field" style="grid-column:1/-1"><label>메모(증명서 아래 작게, 선택)</label><input id="ci_memo" placeholder="예: 제2026-1기 학습 문답"></div>' +
      '</div>' +
      '<div id="ci_link" style="font-size:.8rem;margin-top:8px;min-height:1.2em;color:#A7A6A3"></div>' +
      '<div id="ci_day" style="font-size:.8rem;margin-top:4px"></div>' +
      '<div id="ci_res" style="font-size:.8rem;margin-top:4px;color:#111111"></div>' +
      '<label id="ci_gjw" style="display:none;align-items:center;gap:7px;margin-top:10px;font-size:.86rem;color:#201F1C"><input type="checkbox" id="ci_gj" checked> <span id="ci_gjt"></span></label>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:16px;flex-wrap:wrap"><button class="btn btn-solid" id="ci_go" style="padding:9px 22px">발급하고 인쇄</button><button class="btn btn-line" id="ci_x" style="padding:9px 16px">닫기</button><span id="ci_msg" style="font-size:.84rem"></span></div>';
    var $ = function (id) { return m.box.querySelector('#' + id); };
    var pick = null, autoRes = null, dayAuto = { rite: '', qa: '' };
    // 교적에서 고른 성도: 학습받은 날 ← 교적 학습일, 세례받은 날 ← 교적 세례일(2026-10-26 담임목사 "학습 받은 날이 연동이 되지 않는데").
    //   같은 종류로 앞서 낸 증명서(취소 안 된 것)가 있으면 그 문답일·예식일도 쓴다. 손으로 고친 날짜는 덮지 않는다.
    function fillDays() {
      var k = $('ci_kind').value, m = pick, rite = '', qa = '', from = '';
      if (m) {
        var prev = D.certs.filter(function (c) { return !c.voided_at && c.kind === k && m.key && c.member_key === m.key; })[0];
        if (k === '학습' && m.learn) { rite = m.learn; from = '교적의 학습일'; }
        else if ((k === '세례' || k === '유아세례') && m.bap) { rite = m.bap; from = '교적의 세례일'; }
        if (!rite && prev && prev.rite_date) { rite = d10(prev.rite_date); from = '앞서 낸 증명서(' + prev.cert_no + ')'; }
        if (prev && prev.qa_date) qa = d10(prev.qa_date);
      }
      [['ci_rite', 'rite', rite], ['ci_qa', 'qa', qa]].forEach(function (x) {
        var el = $(x[0]); if (el.value === '' || el.value === dayAuto[x[1]]) { el.value = x[2]; dayAuto[x[1]] = x[2]; }
      });
      var lab = $('ci_rite_l').textContent, day = $('ci_day'), col = k === '학습' ? '학습일' : (k === '세례' || k === '유아세례') ? '세례일' : '';
      if (!m) { day.textContent = ''; return; }
      if (rite) { day.style.color = '#111111'; day.textContent = '📅 ' + lab + ' ' + rite + ' — ' + from + '에서 가져왔습니다.'; }
      else if (col) { day.style.color = '#62615E'; day.textContent = '📅 교적에 ' + col + '이 비어 있습니다. ' + lab + '을 적으시면 아래 ‘교적도 고치기’로 교적에도 저장됩니다.'; }
      else day.textContent = '';
    }
    m.box.querySelector('#ci_x').onclick = m.close;
    // 강의실 밖에서 고른 성도: 그 성도의 강의실 이수 기록(같은 과정)이 있으면 증명서에 함께 적는다
    function findRes() {
      autoRes = null;
      if (!r && pick && pick.key) {
        var c = COURSE_OF_KIND[$('ci_kind').value];
        autoRes = c ? D.results.filter(function (x) { return x.passed && x.course === c && x.member_key === pick.key; })[0] || null : null;
      }
      $('ci_res').textContent = autoRes ? '📖 강의실 ' + (COURSE[autoRes.course] || '') + ' 과정 이수 기록(' + dday(autoRes.created_at) + ' · ' + autoRes.score + '점)이 있어 증명서에 함께 적습니다.' : '';
    }
    function syncKind() {
      var k = $('ci_kind').value, inf = k === '유아세례';
      $('ci_rite_l').textContent = k === '학습' ? '학습받은 날' : k === '입교' ? '입교한 날' : '세례받은 날';
      $('ci_name_l').textContent = inf ? '자녀 성명' : '성명';
      $('ci_par_w').style.display = inf ? '' : 'none';
      var w = $('ci_gjw');
      if (pick && pick.id) {
        w.style.display = 'flex';
        $('ci_gjt').textContent = '교적도 고치기 — 신급 ‘' + (pick.grade || '없음') + '’ → ‘' + k + '’' + (k === '세례' || inf ? ' · 세례일 = 세례받은 날' : k === '학습' && pick.hasLearn ? ' · 학습일 = 학습받은 날(세례 대상 판단에 쓰임)' : '') + ' (교적관리 권한 필요)';
      } else w.style.display = 'none';
    }
    function showPick(mm) {
      pick = mm;
      if (mm && !kindTouched && KIND_BY_GRADE[mm.grade || ''] && Object.prototype.hasOwnProperty.call(KIND_BY_GRADE, mm.grade || '')) $('ci_kind').value = KIND_BY_GRADE[mm.grade || ''];
      var h = $('ci_link');
      if (mm) { h.style.color = '#111111'; h.innerHTML = '🔗 교적 연결: <b>' + esc(mm.name) + '</b> · ' + esc([mm.birth, mm.grade, mm.role].filter(Boolean).join(' · ')); if (mm.birth && !$('ci_birth').value) $('ci_birth').value = mm.birth; }
      else if (r && r.member_key && $('ci_kind').value !== '유아세례') { h.style.color = '#111111'; h.textContent = '🔗 교적 연결: ' + r.member_key; }
      else { h.style.color = '#A7A6A3'; h.textContent = '교적 미연결 — 이름만 기록됩니다(이름을 지우고 다시 입력하면 교적에서 고를 수 있습니다).'; }
      syncKind(); fillDays(); findRes();
    }
    $('ci_kind').onchange = function () { kindTouched = true; syncKind(); fillDays(); findRes(); };
    loadGJ().then(function () {
      memberPicker($('ci_name'), $('ci_link'), function (mm) { showPick(mm); });
      showPick(r && r.member_key && !infant0 ? gjByKey(r.member_key) : null);
    });
    $('ci_go').onclick = function () {
      var name = $('ci_name').value.trim(), kind = $('ci_kind').value, msg = $('ci_msg');
      if (!name) { msg.style.color = '#A33A2A'; msg.textContent = '성명을 적어 주십시오.'; return; }
      var key = pick ? pick.key : (r && kind !== '유아세례' ? r.member_key : null), par = kind === '유아세례' ? $('ci_par').value.trim() : '';
      if (!key && !confirm('교적에서 고르지 않아 성도별 자료실에 연결되지 않습니다. 이름만으로 발급할까요?\n(교적에서 고르려면 ‘취소’ 뒤 이름을 다시 입력해 목록에서 고르십시오.)')) return;
      var resId = r ? r.id : (autoRes ? autoRes.id : null);
      var rite = $('ci_rite').value || null;
      var w = window.open('', '_blank');   // 팝업 차단을 피하려고 누른 순간에 창을 연다
      $('ci_go').disabled = true; msg.style.color = '#898885'; msg.textContent = '발급하는 중…';
      X.api('POST', 'rpc/edu_cert_issue', {
        p_kind: kind, p_result: resId, p_member_key: key || null, p_member_name: name, p_birth: $('ci_birth').value || null,
        p_qa_date: $('ci_qa').value || null, p_rite_date: rite, p_officiant: $('ci_off').value, p_church: $('ci_church').value,
        p_issued_on: $('ci_on').value || null, p_memo: $('ci_memo').value
      }).then(function (res) {
        if (!res || !res.ok) { var er = new Error((res && res.error) || '발급하지 못했습니다.'); er.why = res && res.why; throw er; }
        var url = 'edu-print.html?cert=' + res.id;
        if (w) w.location.href = url; else window.open(url, '_blank');
        var after = Promise.resolve('');
        if (pick && pick.id && $('ci_gj').checked && window.WPF) {
          var f = { '신급': kind }; if ((kind === '세례' || kind === '유아세례') && rite) f['세례일'] = rite; if (kind === '학습' && rite && pick.hasLearn) f['학습일'] = rite;
          after = WPF.call('updateGyojeok', { id: pick.id, fields: f }).then(function () { pick.grade = kind; if (f['세례일']) pick.bap = rite; return ' · 교적 신급을 고쳤습니다'; }, function (e) { return ' · 교적은 고치지 못했습니다(' + e.message + ')'; });
        }
        if (par) {
          var gjDone = after;
          after = X.api('PATCH', 'edu_certificates?id=eq.' + res.id, { parents: par }, 'return=minimal').then(function () { return gjDone; },
            function (e) { return gjDone.then(function (t) { return t + ' · 부모 이름은 저장하지 못했습니다(' + e.message + ')'; }); });
        }
        return after.then(function (extra) { return X.api('GET', 'edu_certificates?id=eq.' + res.id + '&select=*').then(function (rows) { if (rows && rows[0]) D.certs.unshift(rows[0]); return extra; }); })
          .then(function (extra) { msg.style.color = 'green'; msg.textContent = '✓ ' + res.cert_no + ' 발급했습니다' + extra + '. 자료실에도 보관했습니다.'; $('ci_go').textContent = '발급됨'; if (done) done(); });
      }).catch(function (e) {
        if (w) w.close();
        $('ci_go').disabled = false; msg.style.color = '#A33A2A';
        msg.textContent = notReady(e) ? '준비 중 — SQL 20261025_1600 을 먼저 실행해 주십시오.'
          : kind === '유아세례' && /종류|kind/.test(e.message || '') ? '유아세례 증명서는 SQL 20261025_1800 을 실행한 뒤 발급할 수 있습니다.' : '실패: ' + e.message;
      });
    };
  }

  /* ═════════════ 교회행정 > 증명서 발급 (cert.html, 목회자만) ═════════════ */
  function page(root, ctx) {
    X = ctx;
    root.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
    function draw() {
      if (D.ready !== true) {
        root.innerHTML = '<div class="fin-card"><p style="color:#92918E;margin:0">' + (D.ready === false ? '증명서 대장 표가 아직 없습니다. 마이그레이션 supabase/20261025_1600_edu_classroom.sql 을 먼저 실행해 주십시오.' : '불러오지 못했습니다. 잠시 뒤에 다시 열어 주십시오.') + '</p></div>';
        return;
      }
      var KINDS = [['학습', '학습교인 증명서'], ['세례', '세례교인 증명서'], ['입교', '입교교인 증명서'], ['유아세례', '유아세례 증명서']];
      var yr = String(new Date().getFullYear()), live = D.certs.filter(function (c) { return !c.voided_at; });
      root.innerHTML = '<div class="fin-card ct-top"><h2 style="margin:0 0 4px;font-size:1.15rem;color:var(--accent,#111111)">증명서 발급</h2>' +
        '<p style="margin:0 0 14px;font-size:.86rem;color:#73726F;line-height:1.65;word-break:keep-all">강의실 교육을 받지 않은 성도도 교적에서 골라 발급할 수 있습니다. 강의실 이수 증명서와 같은 양식이며, 발급하면 번호(' + yr + '-학-001 꼴)가 매겨지고 <b>그 성도의 자료실</b>에 들어갑니다. 강의실 이수 기록이 있으면 저절로 함께 적습니다. 올해 ' +
        live.filter(function (c) { return String(c.issued_on || '').slice(0, 4) === yr; }).length + '건 · 전체 ' + live.length + '건.</p>' +
        '<div class="ct-kinds">' + KINDS.map(function (k) { return '<button type="button" class="btn btn-solid" data-kind="' + k[0] + '">＋ ' + k[1] + '</button>'; }).join('') + '</div></div>' +
        '<div class="fin-card"><div id="ctBody"></div></div>';
      Array.prototype.forEach.call(root.querySelectorAll('[data-kind]'), function (b) { b.onclick = function () { issueDialog(null, b.dataset.kind, draw); }; });
      drawCerts(root.querySelector('#ctBody'), draw);
    }
    loadGJ();
    load().then(draw, draw);
  }

  window.WPCEduAdmin = { dash: dash, page: page, open: function (ctx, tab) { X = ctx; openModal(tab); } };
})();
