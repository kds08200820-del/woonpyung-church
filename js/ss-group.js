/* ss-group.js — 강의실 '소그룹 성경공부 모임'(중등부 · 고등부) (2027-01-02 담임목사 지시)
 *  · classroom.js 가 주소 #group… 을 이 파일에 넘긴다: WPCSsGroup.render(rest, ctx) · 첫 화면 칸: mount(slot, ctx)
 *  · 서버: supabase/20270102_1800_ss_group_study.sql · 교재 만드는 법: docs/소그룹-교재.md
 *    #group             부서마다 주차 목록
 *    #group/in/<코드>   인쇄한 교재의 QR(k-logos.com/g/?<코드> → g/index.html)이 여기로 온다 — 로그인 → 입장과 출석
 *    #group/m/<교재>    모임 — 교사는 진행 화면, 학생은 함께 보는 화면(끝난 뒤에는 다시 보기)
 *    #group/print/<교재> 교사가 인쇄하는 학생용 교재(QR 포함)
 *  · 함께 넘기기: 서버가 '바뀌었다'는 신호(Supabase Realtime)를 보내면 다시 읽는다. 신호가 한 번이라도 온 모임은 5초마다, 그 전에는 2초마다 스스로도 읽는다(신호가 막힌 와이파이에서도 넘어가게)
 *  · 장면 종류(t): cover 표지 · choice 고르기 · word 말씀 · talk 풀이 · ask 적는 질문 · name 이름 넣어 읽기 · image 그림 · video 영상
 */
console.log('[ss-group.js] v20270102g4');

(function () {
  var QRGEN = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  var SITE = 'https://k-logos.com/g/?';
  var KIND = { cover: '첫 화면', choice: '여는 질문', word: '말씀', talk: '풀이', ask: '나눔', name: '한 주 살기', image: '그림', video: '영상' };
  // 둥근 선 아이콘(직접 그림) — 장면 종류마다 하나
  var ICON = {
    cover: '<path d="M12 6.8c-1.9-1.5-4.4-2.1-7.3-2.1A1.2 1.2 0 0 0 3.5 5.9v11a1.2 1.2 0 0 0 1.2 1.2c2.9 0 5.4.6 7.3 2.1 1.9-1.5 4.4-2.1 7.3-2.1a1.2 1.2 0 0 0 1.2-1.2v-11a1.2 1.2 0 0 0-1.2-1.2c-2.9 0-5.4.6-7.3 2.1z"/><path d="M12 6.8v13.4"/>',
    choice: '<path d="M12 4c-5 0-8.5 3.2-8.5 7.3 0 2.3 1.1 4.3 2.9 5.6L6 20.2l3.6-1.8c.8.2 1.6.2 2.4.2 5 0 8.5-3.2 8.5-7.3S17 4 12 4z"/><path d="M8.5 11.4h.01M12 11.4h.01M15.5 11.4h.01" stroke-width="2.4"/>',
    talk: '<path d="M8.8 16.2c0-1.3-.7-2-1.4-2.9a6 6 0 1 1 9.2 0c-.7.9-1.4 1.6-1.4 2.9z"/><path d="M9.6 19.8h4.8"/>',
    ask: '<path d="M5 19l.9-3.9L15.8 5.2a2.1 2.1 0 0 1 3 3L8.9 18.1z"/><path d="M13.8 7.2l3 3"/>',
    name: '<circle cx="12" cy="8.2" r="3.9"/><path d="M4.8 20c.6-3.6 3.5-5.7 7.2-5.7s6.6 2.1 7.2 5.7"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><circle cx="9" cy="9.8" r="1.6"/><path d="M4 17l4.6-3.8 3 2.3 4-4 4.7 4.4"/>',
    video: '<rect x="3.5" y="5" width="17" height="14" rx="3.8"/><path d="M10.3 9.3v5.4l4.4-2.7z"/>',
    back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>', next: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>', check: '<path d="M5.5 12.5l4.3 4.3 8.7-9.3"/>'
  };
  ICON.word = ICON.cover;
  function ic(k) { return '<svg class="ssg-i" viewBox="0 0 24 24" aria-hidden="true">' + (ICON[k] || ICON.talk) + '</svg>'; }
  function head(s) { return '<p class="ssg-eye"><span class="ssg-ico">' + ic(s.t) + '</span>' + esc(s.k || KIND[s.t] || '') + '</p>'; }
  var X = null, V = null;        // V: 지금 보는 모임(ss_group_view)
  var SEQ = 0, TIMER = 0, CH = null, TOPIC = '', SUB = false, LOOK = 0, DRAFT = {}, MYNAME = '', SURE = false, NOTE = '', BUSY = false, SIG = '';

  function esc(s) { return X.esc(s); }
  function $(s) { return X.root.querySelector(s); }
  function put(h) { X.root.innerHTML = '<div class="cr-wrap ssg">' + h + '</div>'; }
  function card(h) { put('<div class="cr-card">' + h + '</div>'); }
  function call(name, args) { return X.rpc(name, args).then(function (r) { if (!r || !r.ok) throw new Error((r && r.error) || '처리하지 못했습니다.'); return r; }); }
  function why(e) {
    var m = (e && e.message) || '';
    if (X.notReady(e)) return '소그룹 성경공부 모임을 준비하고 있습니다.';
    try { m = JSON.parse(m).message || m; } catch (x) { }
    return !m || /^[{<]|HTTP|fetch|abort|[a-z]{6}/i.test(m) ? '연결이 고르지 않습니다. 잠시 뒤 다시 해 주십시오.' : m;
  }
  function kd(s) { var p = String(s).split('-'); return +p[1] + '월 ' + +p[2] + '일'; }
  function hm(s) { var d = new Date(s); return d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
  function url(u) { u = String(u || ''); return /^(https:\/\/|images\/|video\/)/.test(u) ? esc(u) : ''; }
  function para(s) { return esc(s).replace(/\n/g, '<br>'); }
  // '지우야' · '민준아' — 받침에 맞춰
  function callName(n) { n = String(n || '').trim(); if (!n) return '○○아'; var c = n.charCodeAt(n.length - 1) - 0xAC00; return n + (c >= 0 && c < 11172 && c % 28 ? '아' : '야'); }
  function crumb(t) { return '<nav class="ssg-crumb" aria-label="위치"><a href="' + (t ? '#group' : '#') + '">' + ic('back') + (t ? '소그룹 성경공부 모임' : '강의실') + '</a></nav>'; }
  function stop() {
    clearTimeout(TIMER); TIMER = 0; SIG = ''; if (WAKE) WAKE.release();
    if (CH) { try { window.__sb.removeChannel(CH); } catch (e) { } CH = null; }
    TOPIC = ''; SUB = false;
  }
  function needLogin(t) {
    card('<h2>' + esc(t) + '</h2><p>교회 홈페이지에 로그인하면 바로 들어갑니다.</p><div class="cr-acts"><button type="button" class="cr-btn" data-login>로그인</button></div>');
    $('[data-login]').onclick = X.openLogin;
  }

  /* ═════════════ 강의실 첫 화면 칸 — 중등부 · 고등부 학생과 교사에게만 ═════════════ */
  function mount(slot, ctx) {
    X = ctx; stop();
    if (!X.sess) return Promise.resolve(false);
    return call('ss_group_home').then(function (r) {
      if (!r.depts.length) return false;
      if (slot && document.body.contains(slot)) {
        slot.innerHTML = '<header class="cr-sect-head"><p class="cr-sect-eye">중등부 · 고등부</p><h2>소그룹 성경공부 모임</h2></header><div class="ssg-home">' +
          r.depts.map(function (d) {
            var l = pick(d.lessons, r.today);
            return '<a class="ssg-door' + '" href="' + (l ? '#group/m/' + l.id : '#group') + '"><span class="ssg-ico">' + ic('cover') + '</span><b>' + esc(d.dept) + '</b><span>' + (l ? esc(l.title) : '교재를 준비하고 있습니다') + '</span><small>' +
              (l ? kd(l.date) + ', ' + stateText(l, r.today) : '') + '</small></a>';
          }).join('') + '</div>';
        slot.hidden = false;
      }
      return true;
    }).catch(function () { return null; });
  }
  // 지금 여는 모임 → 오늘이나 다가오는 가장 가까운 주 → 가장 최근
  function pick(list, today) {
    return list.filter(function (l) { return l.state === 'live'; })[0] || list.filter(function (l) { return l.date >= today; }).slice(-1)[0] || list[0];
  }
  function stateText(l, today) { return l.status === '초안' ? '초안' : l.state === 'live' ? '모임 중' : l.state === 'done' ? '마침' : l.date === today ? '오늘' : l.date > today ? '준비됨' : '모임 없음'; }

  /* ═════════════ 화면 고르기 ═════════════ */
  function render(rest, ctx) {
    X = ctx; stop(); V = null; SURE = false; NOTE = ''; DRAFT = {}; LOOK = 0;
    var seq = ++SEQ, p = (rest && rest[0]) || '', id = (rest && rest[1]) || '';
    if (!X.sess) return needLogin('소그룹 성경공부 모임');
    card('<p class="qt-loading">불러오는 중…</p>');
    if (p === 'in' && id) return whenShown(function () { if (seq === SEQ) enter(id, seq); });
    if ((p === 'm' || p === 'print') && /^[0-9a-f-]{36}$/.test(id)) {
      return call('ss_group_view', { p_lesson: id }).then(function (v) {
        if (seq !== SEQ) return;
        V = v; LOOK = v.cur;
        if (p === 'print' && v.teacher) return sheet();
        draw(); loop(seq);
      }, function (e) { if (seq === SEQ) oops(e); });
    }
    return call('ss_group_home').then(function (r) { if (seq === SEQ) list(r); }, function (e) { if (seq === SEQ) oops(e); });
  }
  function oops(e) { card('<p>' + esc(why(e)) + '</p><div class="cr-acts"><button type="button" class="cr-btn" data-re>다시 열기</button><a class="cr-line" href="#group">모임 목록</a></div>'); $('[data-re]').onclick = X.rerender; }
  // 브라우저가 미리 열어 본 것만으로 출석이 되지 않게, 화면이 정말 보일 때 들어간다
  function whenShown(f) { if (document.prerendering) document.addEventListener('prerenderingchange', f, { once: true }); else f(); }

  function list(r) {
    if (!r.depts.length) return card('<h2>소그룹 성경공부 모임</h2><p>중등부와 고등부 학생, 담당 선생님이 들어오는 곳입니다.<br>학생인데 이 화면이 보이면 선생님께 말씀해 주세요.</p><div class="cr-acts"><a class="cr-line" href="#">강의실 첫 화면</a></div>');
    put(crumb('') + r.depts.map(function (d) {
      return '<section class="ssg-dept"><h2>' + esc(d.dept) + '</h2>' + (d.lessons.length ? '<ol>' + d.lessons.map(function (l) {
        return '<li><a href="#group/m/' + l.id + '"><span><b>' + esc(l.title) + '</b><small>' + kd(l.date) + ', ' + esc(l.scripture) + '</small></span><em class="' + (l.state === 'live' ? 'is-live' : '') + '">' + stateText(l, r.today) + '</em>' + ic('next') + '</a></li>';
      }).join('') + '</ol>' : '<p class="ssg-none">아직 올라온 교재가 없습니다.</p>') + '</section>';
    }).join(''));
  }

  /* ═════════════ QR 로 들어오기 ═════════════ */
  function enter(code, seq) {
    call('ss_group_enter', { p_code: code }).then(function (r) {
      if (seq !== SEQ) return;
      var s = r.state;
      if (s === 'in' || s === 'teacher' || s === 'ended') return X.swap('#group/m/' + r.lesson);
      if (s === 'before') {
        if (!$('[data-again]')) {
          card('<p class="ssg-eye">' + esc(r.dept) + ', ' + kd(r.date) + '</p><h2>아직 소그룹 성경공부 모임이 시작되지 않았습니다</h2><p>선생님이 시작하면 이 화면이 저절로 바뀝니다.</p><div class="cr-acts"><button type="button" class="cr-btn" data-again>다시 입장</button></div>');
          $('[data-again]').onclick = function () { clearTimeout(TIMER); enter(code, seq); };
        }
        return again();
      }
      card(s === 'dept' ? '<h2>' + esc(r.dept) + ' 교재입니다</h2><p>내 부서의 교재에 있는 QR을 찍어 주세요.</p><div class="cr-acts"><a class="cr-btn" href="#group">내 부서 보기</a></div>'
        : s === 'cancelled' ? '<h2>선생님이 입장을 취소했습니다</h2><p>모임에 와 있다면 선생님께 말씀해 주세요.</p>'
          : s === 'unknown' ? '<h2>' + esc(r.dept) + ' 학생 계정이 아닙니다</h2><p>선생님께 말씀하면 이름을 눌러 출석할 수 있습니다.<br>학생 본인 계정인데 이 화면이 보이면 그것도 알려 주세요.</p>'
            : '<h2>열 수 없는 교재입니다</h2><p>이번 주 교재의 QR인지 확인해 주세요.</p>');
    }, function (e) { if (seq !== SEQ) return; if ($('[data-again]')) return again(); oops(e); });
    function again() { clearTimeout(TIMER); TIMER = setTimeout(function () { if (seq === SEQ && $('[data-again]')) { if (document.hidden) again(); else enter(code, seq); } }, 5000); }
  }

  /* ═════════════ 함께 넘기기 ═════════════ */
  function loop(seq) {
    clearTimeout(TIMER);
    if (seq !== SEQ || !$('.ssg-room')) return stop();
    listen(seq); awake();
    TIMER = setTimeout(function () { if (document.hidden) loop(seq); else pull(seq); }, V.state === 'live' ? (SUB ? 5000 : 2000) : 6000);
  }
  // 모임 중에는 교사 태블릿의 화면이 저절로 꺼지지 않게(지원하는 브라우저에서만)
  var WAKE = null, ASK = false;
  function awake() {
    if (V.teacher && V.state === 'live') {
      if (WAKE || ASK || document.hidden || !navigator.wakeLock) return;
      ASK = true;
      navigator.wakeLock.request('screen').then(function (w) { ASK = false; WAKE = w; w.addEventListener('release', function () { WAKE = null; }); if (!V || V.state !== 'live') w.release(); }, function () { ASK = false; });
    } else if (WAKE) WAKE.release();
  }
  var PULL = 0, MOVING = 0;
  function pull(seq) {
    if (MOVING) return loop(seq);      // 넘기는 중에는 옛 장면을 읽어 되돌아가지 않게
    var n = ++PULL;
    return call('ss_group_view', { p_lesson: V.id, p_full: false }).then(function (v) {
      if (seq !== SEQ || n !== PULL) return;      // 늦게 온 답은 버린다
      if (!v.teacher && v.state === 'done' && V.state !== 'done') return call('ss_group_view', { p_lesson: v.id }).then(function (w) { if (seq === SEQ) { V = w; LOOK = 0; draw(); } });
      if (v.teacher) v.slides = V.slides;
      else if (v.state === 'done') v.slides = V.slides;
      if (v.state === 'live') LOOK = v.cur;
      V = v; draw();
    }).catch(function () { }).then(function () { if (seq === SEQ) loop(seq); });
  }
  function listen(seq) {
    var t = V.state === 'live' ? V.topic || '' : '';
    if (t === TOPIC || (t && !window.__sb)) return;
    if (CH) { try { window.__sb.removeChannel(CH); } catch (e) { } CH = null; }
    TOPIC = t; SUB = false;
    if (!t) return;
    function hit() { if (seq === SEQ) { SUB = true; pull(seq); } }
    try {
      var ch = CH = window.__sb.channel(t).on('broadcast', { event: 'room' }, hit);
      if (V.teacher) ch.on('broadcast', { event: 'staff' }, hit);
      ch.subscribe(function (s) { if (CH === ch && s !== 'SUBSCRIBED') SUB = false; });
    } catch (e) { CH = null; }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && V && X && $('.ssg-room')) pull(SEQ); });

  /* ═════════════ 장면 ═════════════ */
  function slideHTML(s, shown) {
    if (!s) return '';
    if (shown) return '<div class="ssg-slide"><p class="ssg-eye"><span class="ssg-ico">' + ic('choice') + '</span>함께 보는 답</p><h2>“' + para(shown) + '”</h2></div>';
    var img = url(s.img), vid = url(s.video);
    return '<div class="ssg-slide is-' + esc(s.t) + '">' + (img ? '<img src="' + img + '" alt="' + esc(s.alt || '') + '">' : '') +
      (vid ? '<video src="' + vid + '" controls playsinline preload="metadata"></video>' : '') +
      (s.t === 'cover' ? '<span class="ssg-ico">' + ic('cover') + '</span>' : head(s)) + '<h2>' + para(s.h) + '</h2>' + (s.body ? '<p class="ssg-body">' + para(s.body) + '</p>' : '') + (s.r ? '<p class="ssg-ref">' + esc(s.r) + '</p>' : '') + '</div>';
  }
  function draw() {
    var h = V.teacher ? teacher() : student();
    if (h === SIG) return;      // 바뀐 것이 없으면 그대로 둔다(적던 글 · 영상이 끊기지 않게)
    var a = document.activeElement, keep = a && a.id && X.root.contains(a) ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
    var old = X.root.querySelector('.ssg-view'), was = SIG;
    SIG = h;
    var oldView = old && old.innerHTML, vid = old && old.querySelector('video');
    put(crumb(V.dept + ' ' + kd(V.date)) + '<div class="ssg-room' + (V.teacher ? ' is-teacher' : ' is-student') + '">' + h + '</div>');
    var now = $('.ssg-view');
    if (vid && now && oldView === now.innerHTML) now.parentNode.replaceChild(old, now);      // 보던 영상은 그대로
    bind();
    if (keep) { var b = document.getElementById(keep.id); if (b) { b.focus({ preventScroll: true }); try { b.setSelectionRange(keep.s, keep.e); } catch (e) { } } }
    if (!was && window.scrollY > 0) $('.ssg-room').scrollIntoView({ block: 'nearest' });
  }

  /* ── 교사 ── */
  function teacher() {
    var live = V.state === 'live', n = V.slides.length, s = V.slides[LOOK] || null, inn = V.students.filter(function (x) { return x.at; }), out = V.students.filter(function (x) { return !x.at; });
    var draft = V.status === '초안';
    var h = '<div class="ssg-bar"><div><h1>' + esc(V.title) + '</h1><p>' + esc(V.dept) + ', ' + kd(V.date) + ', ' + esc(V.scripture) + '</p></div><div class="ssg-acts">' +
      (live ? '<button type="button" class="cr-line" data-end>' + (SURE ? '정말 마칩니다' : '모임 마치기') + '</button>'
        : draft ? '' : '<button type="button" class="cr-btn" data-start>' + (V.state === 'done' ? '다시 열기' : '모임 시작') + '</button>') +
      (live ? '' : '<a class="cr-line" href="#group/print/' + V.id + '">인쇄용 교재</a>') +
      (V.pastor && !live ? '<button type="button" class="' + (draft ? 'cr-btn' : 'cr-line') + '" data-pub="' + (draft ? 1 : '') + '">' + (draft ? '교사에게 공개' : '초안으로 되돌리기') + '</button>' : '') + '</div></div>';
    if (NOTE) h += '<p class="cr-warn" role="alert">' + esc(NOTE) + '</p>';
    if (draft) h += '<p class="ssg-tip">아직 목사님에게만 보이는 초안입니다.</p>';
    else if (V.practice) h += '<p class="ssg-tip">' + (live ? '연습 모임입니다. 출석과 달란트는 기록되지 않습니다.' : '교재 날짜(' + kd(V.date) + ')가 아닌 날에 시작하면 연습이 되어 출석과 달란트가 기록되지 않습니다.') + '</p>';
    else if (!live) h += '<p class="ssg-tip">' + (V.state === 'done' ? '모임을 마쳤습니다. 이제 QR을 찍어도 출석은 되지 않고, 학생은 교재만 다시 볼 수 있습니다.' : '모임 시작을 누른 뒤부터 학생이 QR로 들어올 수 있습니다. 아래에서 장면을 미리 넘겨 볼 수 있습니다.') + '</p>';
    // 왼쪽은 선생님이 보며 이끄는 강의안, 오른쪽은 학생 휴대폰에 보이는 화면과 명단(태블릿 기준, 담임목사 2027-01-02)
    h += '<div class="ssg-two"><div><ol class="ssg-toc">' + V.slides.map(function (x, i) { return '<li><button type="button" data-jump="' + i + '"' + (i === LOOK ? ' aria-current="true"' : '') + '><span>' + (i + 1) + '</span>' + esc(x.k || KIND[x.t] || '') + '</button></li>'; }).join('') + '</ol>' +
      plan(s) + answers(s, live) +
      '<div class="ssg-ctl"><button type="button" class="cr-line" data-go="-1"' + (LOOK > 0 ? '' : ' disabled') + '>이전</button><span>' + (LOOK + 1) + ' / ' + n + '</span><button type="button" class="cr-btn" data-go="1"' + (LOOK < n - 1 ? '' : ' disabled') + '>다음</button></div></div>';
    h += '<aside><section><h3>학생 화면</h3><div class="ssg-view">' + slideHTML(s, live && V.shown) + (s && s.t === 'choice' && !(live && V.shown) ? '<ul class="ssg-pv">' + (s.options || []).map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul>' : '') + '</div></section><section><h3>입장한 학생 <b>' + inn.length + '명</b></h3>' + (inn.length ? '<ol class="ssg-in">' + inn.map(function (x) {
      return '<li><b>' + esc(x.name) + '</b><small>' + hm(x.at) + ' ' + (x.method === 'qr' ? 'QR' : '선생님 확인') + '</small>' + (live ? '<button type="button" data-off="' + esc(x.key) + '" aria-label="' + esc(x.name) + ' 입장 취소">취소</button>' : '') + '</li>';
    }).join('') + '</ol>' : '<p class="ssg-none">아직 없습니다.</p>') + '</section>' +
      (out.length ? '<section><h3>아직 안 온 학생 <b>' + out.length + '명</b></h3>' + (live ? '<p class="ssg-none">휴대폰이 없는 학생은 이름을 누르면 출석합니다.</p>' : '') + '<div class="ssg-out">' + out.map(function (x) { return '<button type="button" data-on="' + esc(x.key) + '"' + (live ? '' : ' disabled') + '>' + esc(x.name) + '</button>'; }).join('') + '</div></section>' : '') + '</aside></div>';
    return h;
  }
  // 강의안(note): 첫 줄이 「5분」이면 시간, 「> 」로 시작하는 줄은 학생에게 하는 말, 나머지는 선생님이 참고하는 글
  function plan(s) {
    if (!s) return '';
    var rows = String(s.note || '').split('\n').filter(function (x) { return x.trim(); }), time = /^\d+분$/.test((rows[0] || '').trim()) ? rows.shift().trim() : '';
    return '<section class="ssg-plan"><div class="ssg-plan-h">' + head(s) + (time ? '<span>' + time + '</span>' : '') + '</div>' + (rows.length ? '' : '<p class="say">' + para(s.h) + '</p>') +
      rows.map(function (x) { return x.charAt(0) === '>' ? '<p class="say">' + esc(x.slice(1).trim()) + '</p>' : '<p>' + esc(x) + '</p>'; }).join('') + '</section>';
  }
  function answers(s, live) {
    if (!s || (s.t !== 'choice' && s.t !== 'ask')) return '';
    var a = V.answers.filter(function (x) { return x.no === LOOK; }), h = '<section class="ssg-ans"><h3>들어온 답 <b>' + a.length + '명</b></h3>';
    if (s.t === 'choice') return h + '<ul>' + (s.options || []).map(function (o, i) {
      var w = a.filter(function (x) { return x.choice === i; });
      return '<li><span>' + esc(o) + (w.length ? '<small>' + esc(w.map(function (x) { return x.name; }).join(', ')) + '</small>' : '') + '</span><b>' + w.length + '명</b></li>';
    }).join('') + '</ul></section>';
    return h + (a.length ? '<ul>' + a.map(function (x) {
      return '<li><span>' + para(x.body) + '<small>' + esc(x.name) + '</small></span>' + (live ? '<button type="button" class="cr-line cr-sm" data-show="' + (V.shownId === x.id ? '' : x.id) + '">' + (V.shownId === x.id ? '내리기' : '함께 보기') + '</button>' : '') + '</li>';
    }).join('') + '</ul><p class="ssg-none">함께 보기를 누르면 이름 없이 모두의 화면에 나옵니다.</p>' : '<p class="ssg-none">아직 없습니다.</p>') + '</section>';
  }

  /* ── 학생 ── */
  function student() {
    if (V.state === 'done') {
      var n = (V.slides || []).length, s = (V.slides || [])[LOOK], m = V.mine[LOOK];
      return '<p class="ssg-tip">' + (V.attended ? '출석했습니다. ' : '') + '끝난 모임입니다. 교재를 다시 볼 수 있습니다.</p><div class="ssg-view">' + slideHTML(s) + '</div><div class="ssg-ctl"><button type="button" class="cr-line" data-go="-1"' + (LOOK > 0 ? '' : ' disabled') + '>이전</button><span>' + (LOOK + 1) + ' / ' + n + '</span><button type="button" class="cr-btn" data-go="1"' + (LOOK < n - 1 ? '' : ' disabled') + '>다음</button></div>' +
        (m && s ? '<div class="ssg-in-box"><b>내가 보낸 답</b><p>' + para(s.t === 'choice' ? (s.options || [])[m.choice] : m.body) + '</p></div>' : '') + nameBox(s);
    }
    if (!V.entered) return '<div class="cr-card"><h2>' + (V.state === 'live' ? '교재의 QR을 찍어 들어오세요' : '아직 소그룹 성경공부 모임이 시작되지 않았습니다') + '</h2><p>' + esc(V.title) + ', ' + esc(V.scripture) + '<br>' +
      (V.state === 'live' ? '종이 교재 오른쪽 위에 QR이 있습니다. 카메라가 안 되면 선생님께 말씀해 주세요.' : kd(V.date) + ' 모임에서 선생님이 시작하면 QR로 들어옵니다.') + '</p></div>';
    var c = V.slide, mine = V.mine[V.cur], h = '<div class="ssg-view">' + slideHTML(c, V.shown) + '</div>';
    if (!V.shown && c && c.t === 'choice') h += '<div class="ssg-in-box ssg-opts">' + (c.options || []).map(function (o, i) { return '<button type="button" data-pick="' + i + '" aria-pressed="' + !!(mine && mine.choice === i) + '"><span>' + esc(o) + '</span>' + ic('check') + '</button>'; }).join('') + priv() + '</div>';
    if (!V.shown && c && c.t === 'ask') h += '<div class="ssg-in-box"><label for="ssgTxt">내 생각</label><textarea id="ssgTxt" rows="4" maxlength="1000"></textarea><button type="button" class="cr-btn" data-send>' + (mine ? '고쳐 보내기' : '선생님께 보내기') + '</button>' + (mine ? '<p class="ssg-ok">보냈습니다.</p>' : '') + priv() + '</div>';
    if (!V.shown) h += nameBox(c);
    return h + (NOTE ? '<p class="cr-warn" role="alert">' + esc(NOTE) + '</p>' : '') + '<p class="ssg-foot">' + (V.practice ? '연습 모임입니다' : '출석했습니다') + '. 선생님 화면과 함께 넘어갑니다. ' + (V.cur + 1) + ' / ' + V.total + '</p>';
  }
  function priv() { return '<p class="ssg-none">나와 선생님, 담임목사님만 봅니다.</p>'; }
  function nameBox(s) { return s && s.t === 'name' ? '<div class="ssg-in-box"><label for="ssgName">내 이름</label><input id="ssgName" type="text" maxlength="10" autocomplete="off"><p class="ssg-named" aria-live="polite"></p></div>' : ''; }

  /* ── 누르기 ── */
  function act(name, args, b) {
    if (BUSY) return; BUSY = true; if (b) b.disabled = true;
    var seq = SEQ; args.p_lesson = V.id; PULL++;
    return call(name, args).then(function () { NOTE = ''; }, function (e) { NOTE = why(e); }).then(function () { BUSY = false; SURE = false; if (seq === SEQ) { SIG = ''; return pull(seq); } });
  }
  function goTo(i) {
    if (i < 0 || i >= V.slides.length) return;
    LOOK = i;
    if (!V.teacher || V.state !== 'live') return draw();
    V.cur = i; V.shown = null; V.shownId = null; draw();      // 먼저 넘기고 서버에 알린다
    var seq = SEQ; PULL++; MOVING++;
    call('ss_group_move', { p_lesson: V.id, p_no: i }).then(function () { NOTE = ''; }, function (e) { NOTE = why(e); }).then(function () { MOVING--; if (seq === SEQ && !MOVING) pull(seq); });
  }
  function bind() {
    function on(sel, f) { Array.prototype.forEach.call(X.root.querySelectorAll(sel), function (b) { b.onclick = function () { f(b); }; }); }
    on('[data-go]', function (b) { goTo(LOOK + +b.getAttribute('data-go')); });
    on('[data-jump]', function (b) { goTo(+b.getAttribute('data-jump')); });
    on('[data-start]', function (b) { act('ss_group_start', {}, b); });
    on('[data-end]', function (b) { if (!SURE) { SURE = true; draw(); setTimeout(function () { if (SURE) { SURE = false; if ($('.ssg-room')) draw(); } }, 4000); return; } act('ss_group_end', {}, b); });
    on('[data-pub]', function (b) { act('ss_group_publish', { p_open: !!b.getAttribute('data-pub') }, b); });
    on('[data-on]', function (b) { act('ss_group_mark', { p_key: b.getAttribute('data-on'), p_on: true }, b); });
    on('[data-off]', function (b) { act('ss_group_mark', { p_key: b.getAttribute('data-off'), p_on: false }, b); });
    on('[data-show]', function (b) { act('ss_group_show', { p_answer: +b.getAttribute('data-show') || null }, b); });
    on('[data-pick]', function (b) { act('ss_group_answer', { p_no: V.cur, p_choice: +b.getAttribute('data-pick'), p_body: null }, b); });
    var t = $('#ssgTxt'), no = V.cur;
    if (t) {
      t.value = DRAFT[no] != null ? DRAFT[no] : (V.mine[no] && V.mine[no].body) || '';
      t.oninput = function () { DRAFT[no] = t.value; };
      on('[data-send]', function (b) { act('ss_group_answer', { p_no: no, p_choice: null, p_body: t.value }, b); });
    }
    var i = $('#ssgName');
    if (i) {
      var c = V.slide || (V.slides || [])[LOOK], say = function () { $('.ssg-named').textContent = String(c.tpl || '').replace(/\{이름\}/g, callName(MYNAME)); };
      i.value = MYNAME; i.oninput = function () { MYNAME = i.value; say(); }; say();
    }
  }

  /* ═════════════ 인쇄용 교재(학생용, QR 포함) ═════════════ */
  function load() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = QRGEN;
      s.onload = function () { window.qrcode ? res(window.qrcode) : rej(); }; s.onerror = rej; document.head.appendChild(s);
    });
  }
  function sheet() {
    var line = '<i class="ssg-ln"></i>';
    put(crumb('인쇄용 교재') + '<div class="ssg-acts ssg-noprint"><button type="button" class="cr-btn" data-print disabled>인쇄</button><a class="cr-line" href="#group/m/' + V.id + '">모임 화면</a></div>' +
      (V.status === '초안' ? '<p class="cr-warn ssg-noprint">초안입니다. 공개해야 QR이 열립니다.</p>' : '') +
      '<article class="ssg-paper"><header><div><p>운평장로교회 ' + esc(V.dept) + ', ' + String(V.date).split('-')[0] + '년 ' + kd(V.date) + '</p><h1>' + esc(V.title) + '</h1><p>' + esc(V.scripture) + '</p><p class="nm">이름</p></div><div class="qr"><div data-qr></div><small>찍으면 입장과 출석</small></div></header>' +
      V.slides.map(function (s) {
        if (s.t === 'cover' || s.t === 'video') return '';
        var img = url(s.img);
        return '<section class="is-' + esc(s.t) + '"><h2><span class="ssg-ico">' + ic(s.t) + '</span>' + esc(s.k || KIND[s.t] || '') + '</h2><div>' + (img ? '<img src="' + img + '" alt="">' : '') + '<p class="' + (s.t === 'word' ? 'wd' : '') + '">' + para(s.h) + '</p>' + (s.body ? '<p>' + para(s.body) + '</p>' : '') + (s.r ? '<small>' + esc(s.r) + '</small>' : '') +
          (s.t === 'choice' ? '<ul>' + (s.options || []).map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul>' : '') +
          (s.t === 'ask' ? line + line + line : '') + (s.t === 'name' ? '<p class="wd">' + esc(String(s.tpl || '').replace(/\{이름\}/g, '____________')) + '</p>' : '') + '</div></section>';
      }).join('') + '</article>');
    load().then(function (q) {
      var e = $('[data-qr]'); if (!e) return;
      var c = q(0, 'M'); c.addData(SITE + V.code); c.make(); e.innerHTML = c.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
      var b = $('[data-print]'); b.disabled = false; b.onclick = function () { window.print(); };
    }, function () { var e = $('[data-qr]'); if (e) e.textContent = 'QR을 그리지 못했습니다. 새로고침해 주세요.'; });
  }

  window.WPCSsGroup = { render: render, mount: mount };
})();
