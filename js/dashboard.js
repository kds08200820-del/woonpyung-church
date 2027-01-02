/* dashboard.js — 대시보드(dashboard.html): 정회원 전용 개인 홈
 * 오늘의 큐티(아멘 체크)·이번주 설교·주보·진행중인 교육·헌금·가계도·QT 진행표
 * 콘솔: [dashboard.js] v20260701da
 */
console.log('[dashboard.js] v20270102sd1 (교사 담당 부서별 학생 명단 · 나의 봉사 · 재정부장 송금 안내 카드 · 진행중인 교육: 양육반 진도·출결·모임 메모)');

(function () {
  var root = document.getElementById('dashRoot');
  if (!root) return;

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var won = function (n) { return (Number(n) || 0).toLocaleString('ko-KR'); };
  function pad2(n) { return ('0' + n).slice(-2); }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  // 성경 본문(줄마다 "번호 내용")을 절 목록으로 정돈
  function bibleVersesHTML(text) {
    var lines = String(text || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    return lines.map(function (ln) {
      var m = ln.match(/^(\d+)\s*(.*)$/);
      if (m) return '<div class="qtc-verse"><span class="qtc-vn">' + m[1] + '</span><span>' + esc(m[2]) + '</span></div>';
      return '<div class="qtc-verse"><span>' + esc(ln) + '</span></div>';
    }).join('');
  }
  // ── 갓피아(GODpia) 성경 듣기 딥링크 (main.js의 QT 위젯 내부 스코프라 접근 불가 → 자체 보유) ──
  var GODPIA_BASE = 'https://www.godpia.com/read/reading.asp';
  var GODPIA_VOL = {
    '창세기':'gen','출애굽기':'exo','레위기':'lev','민수기':'num','신명기':'deu',
    '여호수아':'jos','사사기':'jdg','룻기':'rut','사무엘상':'1sa','사무엘하':'2sa',
    '열왕기상':'1ki','열왕기하':'2ki','역대상':'1ch','역대하':'2ch','에스라':'ezr',
    '느헤미야':'neh','에스더':'est','욥기':'job','시편':'psa','잠언':'pro',
    '전도서':'ecc','아가':'sng','이사야':'isa','예레미야':'jer','예레미야애가':'lam',
    '에스겔':'ezk','다니엘':'dan','호세아':'hos','요엘':'jol','아모스':'amo',
    '오바댜':'oba','요나':'jnh','미가':'mic','나훔':'nam','하박국':'hab',
    '스바냐':'zep','학개':'hag','스가랴':'zec','말라기':'mal','마태복음':'mat',
    '마가복음':'mrk','누가복음':'luk','요한복음':'jhn','사도행전':'act','로마서':'rom',
    '고린도전서':'1co','고린도후서':'2co','갈라디아서':'gal','에베소서':'eph','빌립보서':'php',
    '골로새서':'col','데살로니가전서':'1th','데살로니가후서':'2th','디모데전서':'1ti','디모데후서':'2ti',
    '디도서':'tit','빌레몬서':'phm','히브리서':'heb','야고보서':'jas','베드로전서':'1pe',
    '베드로후서':'2pe','요한일서':'1jn','요한이서':'2jn','요한삼서':'3jn','유다서':'jud','요한계시록':'rev',
    '창':'gen','출':'exo','레':'lev','민':'num','신':'deu','수':'jos','삿':'jdg','룻':'rut',
    '삼상':'1sa','삼하':'2sa','왕상':'1ki','왕하':'2ki','대상':'1ch','대하':'2ch','스':'ezr',
    '느':'neh','에':'est','욥':'job','시':'psa','잠':'pro','전':'ecc','아':'sng','사':'isa',
    '렘':'jer','애':'lam','겔':'ezk','단':'dan','호':'hos','욜':'jol','암':'amo','옵':'oba',
    '욘':'jnh','미':'mic','나':'nam','합':'hab','습':'zep','학':'hag','슥':'zec','말':'mal',
    '마':'mat','막':'mrk','눅':'luk','요':'jhn','행':'act','롬':'rom','고전':'1co','고후':'2co',
    '갈':'gal','엡':'eph','빌':'php','골':'col','살전':'1th','살후':'2th','딤전':'1ti','딤후':'2ti',
    '딛':'tit','몬':'phm','히':'heb','약':'jas','벧전':'1pe','벧후':'2pe','요일':'1jn','요이':'2jn',
    '요삼':'3jn','유':'jud','계':'rev'
  };
  function godpiaUrl(ref) {
    if (!ref) return GODPIA_BASE;
    var m = String(ref).replace(/\s+/g, ' ').trim().match(/([가-힣]+)\s*(\d+)\s*[:：]/);
    if (!m) return GODPIA_BASE;
    var code = GODPIA_VOL[m[1]];
    return code ? (GODPIA_BASE + '?vol=' + code + '&chap=' + m[2]) : GODPIA_BASE;
  }

  // 묵상/기도(HTML 또는 줄바꿈 텍스트)를 문단 블록으로 변환
  function toParaHTML(text) {
    var s = String(text || '');
    if (!s.trim()) return '';
    if (/<[a-z][\s\S]*>/i.test(s)) return s; // 이미 HTML(리치텍스트)이면 그대로
    return s.split(/\n{2,}/).map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  }

  function sbUser() {
    try {
      var ref = new URL(window.SUPABASE_URL).hostname.split('.')[0];
      var raw = localStorage.getItem('sb-' + ref + '-auth-token');
      if (!raw) return null;
      var s = JSON.parse(raw); s = s.currentSession || s;
      return (s && s.user) || null;
    } catch (e) { return null; }
  }

  // ── 만료된 로그인 새로 받기 (2026-11-22) ──
  //  대시보드는 저장된 토큰을 그대로 읽는데, 오래 안 들어왔다가 열면 토큰이 이미 만료돼
  //  "JWT expired" 로 멈췄다. 시작 전에 만료(1분 이내 포함)면 auth.js 의 클라이언트(window.__sb)로
  //  getSession() 을 불러 새 토큰을 받고(저장소도 갱신됨), 그 클라이언트가 아직 없으면 직접 새로 받는다.
  function sbStore() {
    try {
      var key = 'sb-' + new URL(window.SUPABASE_URL).hostname.split('.')[0] + '-auth-token';
      var raw = localStorage.getItem(key); if (!raw) return null;
      var st = JSON.parse(raw); return { key: key, st: st, cur: st.currentSession || st };
    } catch (e) { return null; }
  }
  function tokenStale() {
    var s = sbStore(); if (!s || !s.cur) return false;
    var exp = Number(s.cur.expires_at) || 0;
    return exp > 0 && exp * 1000 < Date.now() + 60000;
  }
  var _fresh = null;
  function freshToken(force) {
    if (!force && !tokenStale()) return Promise.resolve();
    if (_fresh) return _fresh;
    var waited = 0;
    _fresh = new Promise(function (resolve) {
      (function tryOnce() {
        if (window.__sb && window.__sb.auth) {
          var a = window.__sb.auth;   // 강제: 서버가 만료라 했으면 refreshSession, 아니면 getSession(필요할 때만 새로 받음)
          (force && a.refreshSession ? a.refreshSession() : a.getSession()).then(function () { resolve(); }, function () { resolve(); });
          return;
        }
        if ((waited += 200) < 3000) { setTimeout(tryOnce, 200); return; }
        var s = sbStore(), rt = s && s.cur && s.cur.refresh_token;   // auth.js 가 끝내 안 뜨면 직접
        if (!rt) { resolve(); return; }
        fetch(window.SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', headers: { apikey: window.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: rt })
        }).then(function (r) { return r.json(); }).then(function (d) {
          if (d && d.access_token) {
            var t = s.cur; t.access_token = d.access_token; t.refresh_token = d.refresh_token || rt;
            if (d.expires_at) t.expires_at = d.expires_at; else if (d.expires_in) t.expires_at = Math.floor(Date.now() / 1000) + Number(d.expires_in);
            if (d.user) t.user = d.user;
            localStorage.setItem(s.key, JSON.stringify(s.st));
          }
          resolve();
        }, function () { resolve(); });
      })();
    });
    _fresh.then(function () { _fresh = null; });
    return _fresh;
  }
  // 대시보드를 오래 켜 둬도 끊기지 않게 4분마다 확인
  setInterval(function () { freshToken(); }, 240000);

  // ── 로그인 대기 → 정회원 확인 ──
  var tries = 0;
  function waitLogin() {
    if (!window.FINANCE_API_URL) { showLocked('준비 중', '로그인 기능이 아직 설정되지 않았습니다.'); return; }
    if (window.WPF && WPF.token()) { freshToken().then(boot); return; }
    if (tries++ < 20) { setTimeout(waitLogin, 400); return; }
    showLocked('로그인이 필요합니다', '대시보드는 정회원 로그인 후 이용할 수 있습니다.', true);
  }
  function showLocked(title, msg, offerProfileLink) {
    root.innerHTML = '<div class="member-lock"><div class="lock-icon"></div><h3>' + esc(title) + '</h3><p>' + esc(msg) + '</p></div>';
    var lock = root.querySelector('.member-lock');
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-line'; b.style.marginTop = '12px';
    if (offerProfileLink) {
      b.textContent = '로그인';
      b.onclick = function () { var m = document.getElementById('authModal'); if (m) { m.hidden = false; document.body.style.overflow = 'hidden'; } };
    } else {
      b.textContent = '내 정보로 이동 →';
      b.onclick = function () { location.href = 'admin.html'; };
    }
    lock.appendChild(b);
  }

  function boot(_retried) {
    // 앱을 켜 둔 동안 다시 열면 방금 확인한 내 정보로 먼저 그리고, 확인은 뒤에서 한다(2026-12-28 속도). 창을 닫으면 지워진다(sessionStorage)
    var MEKEY = 'wpc_dash_me', uid = (sbUser() || {}).id, shown = '';
    try { var c = JSON.parse(sessionStorage.getItem(MEKEY) || 'null'); if (c && uid && c.uid === uid && c.me.status === '정회원') shown = JSON.stringify(c.me); } catch (e) { /* noop */ }
    if (shown) renderDashboard(JSON.parse(shown));
    else root.innerHTML = '<p class="qt-loading">확인 중입니다…</p>';
    WPF.call('me').then(function (me) {
      try { sessionStorage.setItem(MEKEY, JSON.stringify({ uid: uid, me: me })); } catch (e) { /* noop */ }
      if (shown && shown === JSON.stringify(me)) return;
      if (me.status !== '정회원' && location.hash === '#tax') { location.replace('admin.html#tax'); return; }   // 교적 인증 전인 분의 신청서는 내 정보에 있다
      if (me.status !== '정회원') { showLocked('정회원 전용 페이지입니다', '교적 인증 후 정회원이 되면 대시보드를 이용할 수 있습니다.'); return; }
      renderDashboard(me);
    }).catch(function (e) {
      // 그래도 만료로 거절되면 한 번만 새로 받고 다시
      if (!_retried && /JWT expired|PGRST303|invalid JWT|token.*expired/i.test(e.message || '')) {
        freshToken(true).then(function () { boot(true); });
        return;
      }
      if (shown) return;   // 잠깐 끊긴 것이면 먼저 그린 화면을 둔다
      showLocked('오류가 발생했습니다', e.message);
    });
  }

  function renderDashboard(me) {
    root.innerHTML =
      '<div class="form-card" style="margin-bottom:22px;padding:16px 18px;">' +
      '<h2 id="dashWelcome" style="margin:0;font-size:1.15rem;color:var(--accent,#111111);">' + esc(me.memberName || '') + '님, 환영합니다</h2>' +
      '</div>' +
      /* 신청서에 교회가 보낸 안내(납부 확인 요청 등)가 있으면 맨 위에 한 줄 (2026-10-10) */
      '<div id="formsNotice"></div>' +
      /* 식탁교제 — 한 달 전부터 그날까지 저절로 (2026-12-26) js/my-service.js */
      '<div id="mealNotice"></div>' +
      /* 헌금봉투 신청 — 대시보드 상단 (2026-12-07 담임목사) js/env-request.js 가 채운다 */
      '<div id="erTop"></div>' +
      /* 대시보드는 '나' 를 돌보는 곳 — 탭: 나의 신앙생활 / 자녀의 신앙생활 / 교사 생활 (자녀·교사 탭은 해당될 때만, 2026-09-29) */
      '<div id="dashTabs"></div>' +
      '<div class="dash-pane" data-pane="me">' +
      /* 재정부장 송금 안내 — 권한 관리의 「재정부장」(관리자는 보낼 것이 있을 때만) (2026-12-13) */
      '<div id="myTransfers"></div>' +
      /* 나의 대표기도 — 봉사위원 '이주의 기도' 차례가 있는 분께만 (2026-11-14) */
      '<div id="myPrayer"></div>' +
      /* 나의 봉사 — 연간 일정 · 교체 요청 · 식탁교제 신청 (2026-12-24) js/my-service.js */
      '<div id="myService"></div>' +
      '<div id="dashQt" style="margin-bottom:22px;"></div>' +
      '<div id="bibleRead" style="margin-bottom:22px;"></div>' +
      '<div id="qtProgress" style="margin-bottom:22px;"></div>' +
      '<div id="myAttend" style="margin-bottom:22px;"></div>' +
      '<div id="ssDash"></div>' +
      '<div id="myEdu" style="margin-bottom:22px;"></div>' +
      '<div id="myDocs" style="margin-bottom:22px;"></div>' +
      '<div id="familyTree" style="margin-bottom:22px;"></div>' +
      /* 신청서 — 헌금 바로 위 (2026-10-10 요청) */
      /* 구제선교위원회 정회원 회비 — 정회원·신청한 분께만 (2026-11-14) */
      '<div id="myMission"></div>' +
      '<div id="myForms" style="margin-bottom:22px;"></div>' +
      /* 헌금은 맨 밑(2026-09-29 요청) */
      '<div class="form-card" style="margin-bottom:22px;padding:16px 18px;"><h3 style="margin:0 0 10px;font-size:1rem;color:var(--accent,#111111);">헌금</h3><div id="offeringTax"></div><div id="offeringList"><p class="qt-loading">불러오는 중…</p></div></div>' +
      '</div>' +
      '<div class="dash-pane" data-pane="kids" style="display:none"><div id="kidsDash"></div></div>' +
      '<div class="dash-pane" data-pane="teach" style="display:none"><div id="teacherDash"></div></div>' +
      '<p style="text-align:center;margin-top:14px;"><a class="btn btn-line" href="home.html#qt">이번 주 말씀·주보는 홈에서 보기 →</a></p>';
    dashTabs();
    loadWelcomeName(me);
    loadTodayQt(me);
    loadBibleReading(me);
    loadQtProgress(me);
    loadMyEdu(me);
    loadAttendance(me);
    loadSundaySchool(me);
    loadOfferings(me);
    if (window.WPCTax) WPCTax.mount(document.getElementById('offeringTax'), me);   /* 기부금 영수증 신청 */
    loadMyDocs(me);
    loadFamily(me);
    loadMyForms();
    loadKids(me);
    loadMyPrayer();
    if (window.MyService) MyService.load(document.getElementById('myService'), brFetch, { notice: document.getElementById('mealNotice'), show: function () { dashShow('me', false); } });
    loadMyMission();
    loadMyTransfers();
  }

  /* ================= 재정부장 송금 안내 (2026-12-13 담임목사 지시) =================
     재정관리 ▸ 지출결의서 「지급 완료로 적기」에서 고른 줄이 rpc fin_transfer_list 로 온다(supabase/20261213_1300).
     그리는 일은 js/fin-transfers.js(FinTransfers.card) — 처음 쓸 때 한 번 불러온다.
     재정부장이 아니면(대부분의 성도) show=false 라 칸을 그리지 않는다. 관리자는 보낼 것이 있을 때만. 함수가 없으면(SQL 실행 전) 조용히 숨긴다. */
  function loadMyTransfers() {
    var el = document.getElementById('myTransfers'); if (!el) return;
    brFetch('rpc/fin_transfer_list', { method: 'POST', body: JSON.stringify({ p_limit: 100 }) }).then(function (r) {
      if (!r || !r.show || (!r.treasurer && !(r.admin && r.pending && r.pending.length))) { el.innerHTML = ''; return; }
      function go() { window.FinTransfers.card(el, { data: r }); }
      if (window.FinTransfers) { go(); return; }
      var s = document.createElement('script');
      s.src = 'js/fin-transfers.js?v=20261213tr1';
      s.onload = function () { if (window.FinTransfers) go(); };
      document.body.appendChild(s);
    }).catch(function () { el.innerHTML = ''; });
  }

  /* ================= 나의 대표기도 (2026-11-14 담임목사 지시) =================
     설정 → 연간 봉사위원의 '이주의 기도'에서 내 차례(교적 이름으로 맞춤)를 my_rep_prayers() 로 받는다.
     권사님 차례: 예배 매니저에 저장된 기도문, 아직 없으면 같은 생성기(js/rep-prayer.js)로 만든 글 — 절기·계절·그 주일 설교가 들어간다.
     장로님 차례: 날짜만. 지난 기도문은 접어서. 차례가 없으면(대부분의 성도) 칸을 그리지 않는다. 함수가 없으면(SQL 실행 전) 조용히 숨긴다. */
  var MP_GUIDE = ['예배 20분 전에 도착해 묵상하며 기도로 준비합니다.', '예배 10분 전, 강대상 왼편 기도자석에서 기도로 준비합니다.',
    '주중에 기도문을 3번 이상 소리 내어 읽고, 3분을 넘기지 않습니다.', '준비한 기도문은 예배부위원의 안내를 따라 ‘파일’에 넣어 주세요.'];
  function loadMyPrayer() {
    var el = document.getElementById('myPrayer'); if (!el) return;
    brFetch('rpc/my_rep_prayers', { method: 'POST', body: '{}' }).then(function (r) {
      if (!r || !r.ok || !r.items || !r.items.length) { el.innerHTML = ''; return; }
      var today = r.today || todayStr(), RP = window.RepPrayer;
      var hist = r.items.filter(function (x) { return x.body; }).map(function (x) { return { sdate: x.sdate, body: x.body, source: x.source }; });
      var up = r.items.filter(function (x) { return x.sdate >= today; }).sort(function (a, b) { return a.sdate < b.sdate ? -1 : 1; });
      var past = r.items.filter(function (x) { return x.sdate < today && x.body; });
      function textOf(x) {
        if (x.body) return x.body;
        if (RP && RP.needsPrayer(x.person)) return RP.generate({ date: x.sdate, person: x.person, title: x.title, scripture: x.scripture, history: hist });
        return '';
      }
      function dayLabel(x) { var d = new Date(x.sdate + 'T00:00:00'); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일' + (RP ? ' · ' + RP.sundayLabel(x.sdate).replace(/^\d+월 /, '') : ''); }
      function dday(x) { var n = Math.round((new Date(x.sdate + 'T00:00:00') - new Date(today + 'T00:00:00')) / 864e5); return n === 0 ? '오늘' : 'D-' + n; }
      var big = false; try { big = localStorage.getItem('wpc-mp-big') === '1'; } catch (e) { }
      function para(t) { return '<div class="mp-text" style="white-space:pre-wrap;font-family:\'Noto Serif KR\',serif;line-height:1.95;font-size:' + (big ? '1.12rem' : '.98rem') + ';color:#2B2A28;background:#FBFAF8;border:1px solid #EFEDEA;border-radius:3px;padding:14px 16px;margin-top:8px">' + esc(t) + '</div>'; }
      var anyText = past.length > 0 || up.some(function (x) { return !!textOf(x); });
      var html = '<div class="form-card" style="margin-bottom:22px;padding:16px 18px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px"><h3 style="margin:0;font-size:1rem;color:var(--accent,#111111);">나의 대표기도</h3>' +
        (anyText ? '<button type="button" id="mpBig" class="btn btn-line" style="padding:4px 10px;font-size:.8rem;min-height:32px">' + (big ? '글씨 작게' : '글씨 크게') + '</button>' : '') + '</div>';
      html += up.map(function (x, k) {
        var t = textOf(x), head = '<span style="font-weight:700;color:var(--accent,#111111)">' + esc(dayLabel(x)) + '</span> <span style="font-size:.8rem;color:#898885">주일 낮 예배 대표기도 · ' + dday(x) + '</span>';
        var ser = x.title ? '<div style="font-size:.8rem;color:#6F6E6B;margin-top:4px">말씀 「' + esc(x.title) + '」' + (x.scripture ? ' ' + esc(x.scripture) : '') + '</div>' : '';
        if (!t) return '<div style="padding:9px 0;border-top:1px solid #F4F3F0">' + head + ser + '</div>';
        return '<details class="mp-item"' + (k === 0 ? ' open' : '') + ' style="padding:9px 0;border-top:1px solid #F4F3F0"><summary style="cursor:pointer;list-style-position:inside">' + head + '</summary>' + ser + para(t) + '</details>';
      }).join('');
      if (past.length) html += '<details style="padding:9px 0;border-top:1px solid #F4F3F0"><summary style="cursor:pointer;font-size:.88rem;color:#5B5A57">지난 기도문 ' + past.length + '편</summary>' +
        past.map(function (x) { return '<details style="margin:6px 0 0 12px"><summary style="cursor:pointer;font-size:.86rem">' + esc(dayLabel(x)) + '</summary>' + para(x.body) + '</details>'; }).join('') + '</details>';
      html += '<details style="padding:9px 0 0;border-top:1px solid #F4F3F0"><summary style="cursor:pointer;font-size:.86rem;color:#5B5A57">대표기도 안내</summary><ol style="margin:8px 0 0;padding-left:20px;font-size:.86rem;line-height:1.8;color:#3C3B39">' +
        MP_GUIDE.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ol></details></div>';
      el.innerHTML = html;
      if (el.querySelector('#mpBig')) el.querySelector('#mpBig').onclick = function () {
        big = !big; try { localStorage.setItem('wpc-mp-big', big ? '1' : '0'); } catch (e) { }
        this.textContent = big ? '글씨 작게' : '글씨 크게';
        Array.prototype.forEach.call(el.querySelectorAll('.mp-text'), function (p) { p.style.fontSize = big ? '1.12rem' : '.98rem'; });
      };
    }).catch(function () { el.innerHTML = ''; });
  }

  /* ================= 구제선교위원회 정회원 회비 (2026-11-14 담임목사 지시) =================
     rpc mission_join_me (supabase/20261114_1500) — 회계가 체크한 이번 회기 회비 칸. 정회원이거나 신청 중일 때만 그린다.
     함수가 없으면(SQL 실행 전) 조용히 숨긴다. 칸: 연납 · 12월 ~ 11월(회기 12월 시작). */
  function loadMyMission() {
    var el = document.getElementById('myMission'); if (!el) return;
    brFetch('rpc/mission_join_me', { method: 'POST', body: '{}' }).then(function (r) {
      var m = r && r.member;
      if (!m || (m.status !== '정회원' && m.status !== '신청')) { el.innerHTML = ''; return; }
      var head = '<div class="form-card" style="margin-bottom:22px;padding:16px 18px;"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:8px">' +
        '<h3 style="margin:0;font-size:1rem;color:var(--accent,#111111);">구제선교위원회 회비</h3><a href="mission.html#join" style="font-size:.8rem;color:#6F6E6B">위원회 페이지 →</a></div>';
      if (m.status === '신청') { el.innerHTML = head + '<p style="margin:0;font-size:.9rem;color:#3C3B39">정회원 가입을 신청하셨습니다. 임원이 확인하면 이곳에 회비 납부 내역이 보입니다.</p></div>'; return; }
      var d = r.dues || {}, P = ['12', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'], year = !!d['연납'];
      var total = 0; Object.keys(d).forEach(function (k) { total += Number(d[k].amount || 0); });
      var months = 0; P.forEach(function (p) { if (d[p]) months++; });
      function cell(lbl, on, tip) { return '<span title="' + esc(tip || '') + '" style="display:inline-block;min-width:3em;margin:0 4px 4px 0;padding:5px 6px;text-align:center;font-size:.8rem;border:1px solid ' + (on ? 'var(--accent,#111111)' : '#E6E5E1') + ';border-radius:2px;background:' + (on ? 'var(--accent,#111111)' : '#fff') + ';color:' + (on ? '#fff' : '#8A8A86') + '">' + lbl + '</span>'; }
      function tip(x) { return x ? Number(x.amount || 0).toLocaleString('ko-KR') + '원 · ' + String(x.date || '').replace(/-/g, '.') : ''; }
      var html = head + '<p style="margin:0 0 8px;font-size:.82rem;color:#6F6E6B">' + esc(r.year) + '년도 회기 · ' + String(r.from || '').replace(/-/g, '.') + ' ~ ' + String(r.to || '').replace(/-/g, '.') + (m.exec ? ' · 실행위원' : '') + '</p><div>' +
        cell('연납', year, tip(d['연납'])) + P.map(function (p) { return cell(Number(p) + '월', year || !!d[p], tip(d[p])); }).join('') + '</div>' +
        '<p style="margin:8px 0 0;font-size:.9rem">' + (year || months === 12 ? '한 해 회비를 모두 내셨습니다' : '낸 달 ' + months + '개월') + ' · 합계 ' + total.toLocaleString('ko-KR') + '원' +
        ' <span style="font-size:.8rem;color:#8A8A86">한 달 ' + Number(r.rate || 10000).toLocaleString('ko-KR') + '원 · 회계가 확인한 것</span></p>' +
                '<p style="margin:6px 0 0;font-size:.82rem;color:#6F6E6B">' + (m.due_day ? '나의 납부일 매달 ' + m.due_day + '일 · ' : '') + '<a href="mission.html#join" style="color:inherit">회비 내기 · 납부일 정하기 →</a></p></div>';
      el.innerHTML = html;
    }).catch(function () { el.innerHTML = ''; });
  }

  /* ================= 신청서 (2026-10-10) — 헌금 바로 위 =================
     그리는 일은 js/forms.js(WPCForms.mineCard)가 한다 — 신청서 페이지·첫 화면 '신청 확인'과 같은 화면·단추.
     카드: 교회가 보낸 안내 → 지금 받는 신청서(신청하기) → 최근 신청 3건 → '신청서 작성 상세 보기'(지난 신청 전부).
     forms.js 가 아직 없으면 한 번 불러온다. 표가 아직 없으면(SQL 실행 전) 카드를 숨긴다. */
  function loadMyForms() {
    var el = document.getElementById('myForms'); if (!el) return;
    function go() { window.WPCForms.mineCard(el, { noticeEl: document.getElementById('formsNotice'), onGo: function () { dashShow('me', false); } }); }
    if (window.WPCForms) { go(); return; }
    var s = document.createElement('script');
    s.src = 'js/forms.js?v=20261111m1';
    s.onload = function () { if (window.WPCForms) go(); };
    document.body.appendChild(s);
  }

  var GRP_STYLE = 'font-family:var(--font, sans-serif);font-size:1.05rem;font-weight:700;color:var(--accent,#111111);margin:32px 0 16px;padding-bottom:8px;border-bottom:2px solid var(--accent,#111111);';
  /* ── 대시보드 탭 — 나의 신앙생활 / 자녀의 신앙생활 / 교사 생활 ──
   * 자녀 탭은 같은 세대에 주일학교 자녀가 있을 때, 교사 탭은 교사단일 때만 생긴다(읽은 뒤 dashTabAdd).
   * 고른 탭은 이 기기에 기억해 두었다가 다음에 들어오면 그 탭부터 연다. */
  var DASH_TABS = [{ id: 'me', label: '나의 신앙생활' }], DASH_CUR = 'me', DASH_KEY = 'wpc-dash-tab';
  var DASH_ORDER = { me: 0, kids: 1, teach: 2 };
  function dashSaved() { try { return localStorage.getItem(DASH_KEY) || ''; } catch (e) { return ''; } }
  function dashTabs() {
    var bar = document.getElementById('dashTabs'); if (!bar) return;
    var many = DASH_TABS.length > 1;
    bar.innerHTML = '<div role="tablist" style="display:flex;align-items:flex-end;gap:' + (many ? '4px' : '0') + ';margin:32px 0 18px;border-bottom:2px solid var(--accent,#111111);">' +
      DASH_TABS.map(function (t) {
        var on = t.id === DASH_CUR;
        return '<button type="button" role="tab" aria-selected="' + on + '" class="dash-tab" data-tab="' + t.id + '" style="background:none;border:0;padding:0 0 8px;margin:0 0 -2px;white-space:nowrap;cursor:' + (many ? 'pointer' : 'default') + ';' +
          (many ? 'flex:1;text-align:center;font-size:clamp(.86rem,3.7vw,1.05rem);' : 'font-size:1.05rem;') +
          'font-family:var(--font, sans-serif);font-weight:700;color:' + (on ? 'var(--accent,#111111)' : '#8A8A86') + ';border-bottom:3px solid ' + (on && many ? 'var(--accent,#111111)' : 'transparent') + ';">' + t.label + '</button>';
      }).join('') + '</div>';
    Array.prototype.forEach.call(bar.querySelectorAll('.dash-tab'), function (b) { b.onclick = function () {
      var prev = DASH_CUR; dashShow(b.dataset.tab, true);
      if (DASH_CUR !== prev && window.WPCBack) WPCBack.step(function () { dashShow(prev, true); });      // 뒤로 가면 직전 탭으로(js/back-guard.js)
    }; });
  }
  function dashShow(id, remember) {
    if (!DASH_TABS.some(function (t) { return t.id === id; })) id = 'me';
    DASH_CUR = id;
    Array.prototype.forEach.call(document.querySelectorAll('.dash-pane'), function (p) { p.style.display = p.dataset.pane === id ? '' : 'none'; });
    if (remember) { try { localStorage.setItem(DASH_KEY, id); } catch (e) { } }
    dashTabs();
  }
  function dashTabAdd(id, label) {
    if (DASH_TABS.some(function (t) { return t.id === id; })) return;
    DASH_TABS.push({ id: id, label: label });
    DASH_TABS.sort(function (x, y) { return DASH_ORDER[x.id] - DASH_ORDER[y.id]; });
    var want = /teacher/.test(location.hash) ? 'teach' : /kids/.test(location.hash) ? 'kids' : /^#(meal|tax)/.test(location.hash) ? 'me' : dashSaved();
    if (want === id) dashShow(id, false); else dashTabs();
  }

  /* 주일학교 권한(ss_context) — 출석·주일학교·자녀 화면이 함께 쓰므로 한 번만 읽는다 */
  var ssCtxP = null;
  function ssContext() {
    if (!ssCtxP) ssCtxP = brFetch('rpc/ss_context', { method: 'POST', body: '{}' }).then(function (c) { return c || {}; }).catch(function () { return {}; });
    return ssCtxP;
  }

  /* ================= 나의 출석 (2026-09-27) =================
     어른: 홈페이지 '오늘의 예배' 단추(예배 시간에만)로 · 어린이: 주일학교 달란트 '출석'·'출석(지각)'으로.
     출석률 = 출석한 주일 ÷ 첫 출석 기록 뒤로 지난 주일 수 (기록을 시작한 2026-09-27 이전은 세지 않는다)
     → 2026-11-11 부터 어른은 담임목사 기준(모인 예배: 주일·수요기도회·새벽기도회) — 아래 attPersonBasis. 어린이는 그대로 */
  var ATT_START = '2026-09-27';
  function attYmd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function attSundays(from, to) {
    var out = [], d = new Date(from + 'T00:00:00'), end = new Date(to + 'T00:00:00');
    while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
    for (; d <= end; d.setDate(d.getDate() + 7)) out.push(attYmd(d));
    return out;
  }
  /* 셈에 넣는 날 — base 에 올해 기록된 날을 보태고, 오늘은 출석했을 때만 넣는다 */
  function attCountDays(base, rows) {
    var today = todayStr(), days = base.slice();
    rows.forEach(function (r) { if (days.indexOf(r.att_date) < 0 && r.att_date.slice(0, 4) === today.slice(0, 4)) days.push(r.att_date); });
    days.sort();
    return days.filter(function (d) { return d !== today || rows.some(function (r) { return r.att_date === today; }); });
  }
  /* 출석 집계 — days: 셈에 넣는 날(정렬됨), rows: 그 사람의 출석 기록 */
  function attStats(days, rows) {
    var byDay = {}; rows.forEach(function (r) { var o = byDay[r.att_date]; if (!o || (o.late && !r.late)) byDay[r.att_date] = r; });
    var came = days.filter(function (d) { return byDay[d]; });
    var late = came.filter(function (d) { return byDay[d].late; }).length;
    var streak = 0; for (var i = days.length - 1; i >= 0 && byDay[days[i]]; i--) streak++;
    return { days: days, byDay: byDay, came: came.length, late: late, absent: days.length - came.length,
             rate: days.length ? Math.round(came.length / days.length * 100) : 0, streak: streak };
  }
  function attColor(rate) { return '#111111'; }
  /* 달별 기둥 그래프 — cols: [{ label, tip, segs: [{ h(px), color }](위에서 아래로), text, textStyle }] */
  var CH_H = 64;
  function monthColumns(cols) {
    var html = cols.map(function (c) {
      var bar = c.segs.length
        ? c.segs.map(function (sg, i) { return '<div style="width:100%;height:' + Math.round(sg.h) + 'px;background:' + sg.color + ';border-radius:' + (i === 0 ? '4px 4px 0 0' : '0') + '"></div>'; }).join('')
        : '<div style="width:100%;height:2px;background:#E6E5E1"></div>';
      return '<div title="' + esc(c.tip) + '" style="flex:1;min-width:22px;max-width:56px;display:flex;flex-direction:column;align-items:center;gap:3px">' +
        '<div style="width:100%;height:' + CH_H + 'px;display:flex;flex-direction:column;justify-content:flex-end;padding:0 3px;box-sizing:border-box">' + bar + '</div>' +
        '<div style="font-size:.7rem;color:#8A8A86;line-height:1.1">' + c.label + '</div>' +
        '<div style="font-size:.72rem;line-height:1.1;' + (c.textStyle || 'color:#C4C3C0') + '">' + c.text + '</div></div>';
    }).join('');
    return '<div style="overflow-x:auto;overflow-y:hidden;margin-top:8px;padding-bottom:2px"><div style="display:flex;gap:2px;min-width:' + (cols.length * 26) + 'px">' + html + '</div></div>';
  }
  function monthRange(fromYm, toYm) {
    var months = [], y = +fromYm.slice(0, 4), m = +fromYm.slice(5, 7);
    while (months.length < 24) { var ym = y + '-' + pad2(m); months.push(ym); if (ym >= toYm) break; m++; if (m > 12) { m = 1; y++; } }
    return months;
  }
  function chartLegend(items) {
    return '<div style="font-size:.72rem;color:#8A8A86;margin-top:4px">' + items.map(function (it) {
      return '<span style="display:inline-block;width:9px;height:9px;background:' + it[0] + ';border-radius:2px;vertical-align:middle"></span> ' + it[1];
    }).join(' &nbsp;') + '</div>';
  }
  /* 출석 월별 그래프 — 달마다 모인 날(회색) 위에 출석한 날(초록)을 쌓는다 */
  function attMonthChart(st, fromYm, toYm, heldWord) {   /* heldWord: '날'(주일) · '예배'(모인 예배 기준) */
    heldWord = heldWord || '날';
    var per = monthRange(fromYm, toYm).map(function (ym) {
      var ds = st.days.filter(function (d) { return d.slice(0, 7) === ym; });
      return { ym: ym, held: ds.length, came: ds.filter(function (d) { return st.byDay[d]; }).length };
    });
    var max = Math.max(1, Math.max.apply(null, per.map(function (x) { return x.held; }))), unit = CH_H / max;
    return monthColumns(per.map(function (x) {
      var mon = (+x.ym.slice(5, 7)) + '월';
      return { label: mon, tip: x.ym.slice(0, 4) + '년 ' + mon + (x.held ? ': 모인 ' + heldWord + ' ' + x.held + '번, 출석 ' + x.came + '번' : ': 기록 없음'),
        segs: x.held ? [{ h: (x.held - x.came) * unit, color: '#E6E5E1' }, { h: x.came * unit, color: '#111111' }].filter(function (sg) { return sg.h > 0; }) : [],
        text: x.held ? x.came + '/' + x.held : '–', textStyle: x.held ? 'font-weight:700;color:' + (x.came === x.held ? '#111111' : '#333333') : '' };
    })) + chartLegend([['#111111', '출석'], ['#E6E5E1', '결석 · 숫자는 출석/모인 ' + heldWord]]);
  }
  /* 출석 그래프(상세 보기 전) — 진행 막대 + 월별 그래프 + (어린이) 격려 한 줄. isChild 면 1월부터, 어른은 셈을 시작한 달부터
     st.days 는 날짜('YYYY-MM-DD') 또는 모인 예배('YYYY-MM-DD|종류') — 앞 10자가 날짜 */
  function attGraph(st, isChild, unitWord, heldWord) {
    if (!st.days.length) { var lc = unitWord.charCodeAt(unitWord.length - 1) - 0xAC00; return '<div style="font-size:.82rem;color:#8A8A86;margin-top:4px">아직 기록된 ' + unitWord + (lc >= 0 && lc < 11172 && lc % 28 === 0 ? '가' : '이') + ' 없습니다</div>'; }
    var today = todayStr(), yr = today.slice(0, 4);
    var fromYm = isChild ? yr + '-01' : st.days[0].slice(0, 7), toYm = today.slice(0, 7);
    return '<div title="출석률 ' + st.rate + '%" style="background:#E6E5E1;border-radius:2px;height:12px;overflow:hidden;margin-top:6px"><div style="width:' + st.rate + '%;height:12px;background:' + attColor(st.rate) + ';border-radius:2px"></div></div>' +
      '<div style="display:flex;justify-content:space-between;font-size:.78rem;color:#8A8A86;margin-top:3px"><span>' + (isChild ? '올해 주일학교가 모인 ' : '') + unitWord + ' ' + st.days.length + '번 중 ' + st.came + '번 출석</span><span>' + esc(st.days[0].slice(5, 10).replace('-', '/')) + '부터</span></div>' +
      attMonthChart(st, fromYm, toYm, heldWord);
  }
  /* 출석 숫자 칸(상세 보기 안) — 출석·결석·연속 (지각 칸은 2026-09-29 뺌). streakUnit: '주'(주일) · '번'(모인 예배) */
  function attNumbers(st, streakUnit) {
    var cell = function (label, val, color) {
      return '<div style="flex:1;min-width:64px;background:#FFFFFF;border:1px solid #E6E5E1;border-radius:2px;padding:8px 6px;text-align:center">' +
        '<div style="font-size:.72rem;color:#8A8A86">' + label + '</div><div style="font-size:1.05rem;font-weight:800;color:' + color + '">' + val + '</div></div>';
    };
    return '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">' +
      cell('출석', st.came + '번', '#111111') + cell('결석', st.absent + '번', st.absent ? '#333333' : '#8A8A86') +
      cell('연속 출석', st.streak + (streakUnit || '주'), 'var(--accent,#111111)') + '</div>';
  }
  function attRateHead(st) {
    return '<span style="margin-left:auto;white-space:nowrap"><span style="font-size:.78rem;color:#8A8A86">출석률 </span><span style="font-size:1.5rem;font-weight:800;color:' + attColor(st.rate) + '">' + st.rate + '%</span></span>';
  }
  function detailsBox(title, body) {
    return '<details style="margin-top:8px"><summary style="cursor:pointer;font-size:.85rem;color:var(--accent,#111111);font-weight:600">' + title + '</summary><div style="margin-top:6px">' + body + '</div></details>';
  }
  /* 어린이 출석 집계 — 올해 주일학교가 모인 날(ssDays) 기준 */
  function attChildStats(rows, ssDays) {
    var sun = rows.filter(function (r) { return r.service === '주일학교'; });
    return attStats(attCountDays((ssDays || []).slice(), sun), sun);
  }
  /* 어른 한 사람(나·배우자) — 그래프만 보이고, 숫자 칸·예배별 날짜는 상세 보기 안에 */
  function attPerson(name, rows) {
    var today = attYmd(new Date());
    var sunRows = rows.filter(function (r) { return /^주일/.test(r.service); });
    var first = rows.length ? rows.map(function (r) { return r.att_date; }).sort()[0] : today;
    var st = attStats(attCountDays(attSundays(first < ATT_START ? ATT_START : first, today), sunRows), sunRows);
    var yr = today.slice(0, 4);
    var wed = rows.filter(function (r) { return r.service === '수요기도회' && r.att_date.slice(0, 4) === yr; }).length;
    var dawn = rows.filter(function (r) { return r.service === '새벽기도회' && r.att_date.slice(0, 4) === yr; }).length;
    return '<div style="padding:10px 0;border-top:1px solid #E6E5E1">' +
      '<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><b>' + esc(name) + '</b>' + attRateHead(st) + '</div>' +
      (wed || dawn ? '<div style="font-size:.85rem;color:#333333;margin-top:4px">올해 수요기도회 ' + wed + '번 · 새벽기도회 ' + dawn + '번</div>' : '') +
      attGraph(st, false, '주일') +
      (rows.length ? detailsBox('상세 보기 — 출석 횟수·예배별 날짜', attNumbers(st) + attDetail(rows)) : '') + '</div>';
  }
  /* ── 출석률의 기준 = 담임목사 (2026-11-11 담임목사: "담임 목사는 예배 인도자이기 때문에 모든 예배에 100% 참석 합니다.
       김동석 목사의 출결이 100이고 그것을 기준으로 다른 사람들의 출결이 비율에 따라 조정 되어야 합니다")
       · 분모 = 모인 예배: 주일(1부·2부·통합은 하루 한 번)·수요기도회·새벽기도회 가운데 누구든 출석한 예배 = 담임목사가 인도한 예배.
         서버 attendance_basis() 가 날짜·종류만 돌려준다(누가 왔는지는 주지 않는다) — supabase/20261111_2330_attendance_pastor_basis.sql
       · 내 출석률 = 내가 출석한 모인 예배 ÷ 내 첫 출석 기록 뒤로 모인 예배. 오늘 예배는 출석했을 때만 셈에 넣는다
       · 담임목사(서버가 내 열쇠 가운데 알려 준 열쇠)는 늘 100% — 기록 시작(9/27) 뒤 모인 예배를 모두 출석으로 본다
       · 그 SQL 을 실행하기 전(함수 없음)이면 예전 셈(주일만, attPerson) ── */
  var ATT_KIND_NAME = { sunday: '주일', wed: '수요기도회', dawn: '새벽기도회', christmas: '성탄 감사예배', yearend: '송구영신예배' };   /* christmas: 2026-12-20 담임목사 "출석으로 기록" · yearend: 같은 방식으로 (2026-12-26) */
  var ATT_KIND_LABEL = { sunday: '주일 낮 예배', wed: '수요기도회', dawn: '새벽기도회', christmas: '성탄 감사예배', yearend: '송구영신예배' };
  function attKind(service) { return service === '주일학교' ? '' : /^주일/.test(service) ? 'sunday' : service === '수요기도회' ? 'wed' : service === '새벽기도회' ? 'dawn' : service === '성탄 감사예배' ? 'christmas' : service === '송구영신예배' ? 'yearend' : ''; }
  var attBasisP = null;
  function attBasis() {
    if (!attBasisP) attBasisP = brFetch('rpc/attendance_basis', { method: 'POST', body: '{}' })
      .then(function (j) { return j && j.ok && Array.isArray(j.held) ? j : null; }).catch(function () { return null; });
    return attBasisP;
  }
  function attPersonBasis(name, rows, basis, isPastor) {
    var today = attYmd(new Date());
    var mine = {};
    rows.forEach(function (r) { var k = attKind(r.service); if (k) mine[r.att_date + '|' + k] = 1; });
    var first = rows.length ? rows.map(function (r) { return r.att_date; }).sort()[0] : today;
    var start = isPastor || first < ATT_START ? ATT_START : first;
    var held = {};
    basis.held.forEach(function (h) { if (h && h.d && ATT_KIND_NAME[h.k]) held[String(h.d).slice(0, 10) + '|' + h.k] = 1; });
    Object.keys(mine).forEach(function (u) { held[u] = 1; });   /* 내가 출석한 예배는 늘 모인 예배 */
    var days = Object.keys(held).filter(function (u) { var d = u.slice(0, 10); return d >= start && d <= today && (d < today || isPastor || mine[u]); }).sort();
    var st = attStats(days, days.filter(function (u) { return isPastor || mine[u]; }).map(function (u) { return { att_date: u, late: false }; }));
    if (isPastor) st.rate = 100;
    /* 예배별로 따로 센다 (2026-11-11 담임목사 "새벽기도회 수요기도회 주일낮예배 출석을 각각 집계해야합니다")
       — 예배마다 분모 = 그 예배가 모인 횟수(= 담임목사 출석), 출석률 = 내 출석 ÷ 그 횟수. 맨 위 '전체'는 세 예배 합계 */
    var per = ['dawn', 'wed', 'sunday', 'christmas', 'yearend'].map(function (k) {
      var ds = days.filter(function (u) { return u.slice(11) === k; });
      var came = ds.filter(function (u) { return st.byDay[u]; }).length;
      return { k: k, held: ds.length, came: came, rate: isPastor ? 100 : (ds.length ? Math.round(came / ds.length * 100) : 0) };
    }).filter(function (p) { return (p.k !== 'christmas' && p.k !== 'yearend') || p.held; });   /* 성탄 감사예배 · 송구영신예배 줄은 드린 뒤에만 */
    var kindRows = per.map(function (p) {
      return '<div class="att-kind" data-k="' + p.k + '" style="display:flex;align-items:center;gap:10px;margin-top:7px">' +
        '<span style="flex:0 0 6.4em;font-size:.88rem;color:#111111;white-space:nowrap">' + esc(ATT_KIND_LABEL[p.k]) + '</span>' +
        '<div style="flex:1 1 auto;min-width:50px;background:#E6E5E1;border-radius:2px;height:10px;overflow:hidden"><div style="width:' + (p.held ? p.rate : 0) + '%;height:10px;background:#111111;border-radius:2px"></div></div>' +
        '<span class="att-kc" style="flex:0 0 auto;min-width:4.6em;text-align:right;font-size:.8rem;color:#8A8A86;white-space:nowrap">' + (p.held ? (isPastor ? p.held + '번' : p.came + '/' + p.held + '번') : '모임 없음') + '</span>' +
        '<b class="att-kr" style="flex:0 0 3.4em;text-align:right;font-size:1rem;white-space:nowrap">' + (p.held ? p.rate + '%' : '–') + '</b></div>';
    }).join('');
    var detailRows = isPastor ? days.map(function (u) { return { att_date: u.slice(0, 10), service: u.slice(11) === 'sunday' ? '주일 예배' : ATT_KIND_NAME[u.slice(11)] }; }) : rows;
    var sumLine = days.length
      ? (isPastor ? '모든 예배를 인도하므로 출석의 기준(100%)입니다 · ' : '') + ['세', '네', '다섯'][per.length - 3] + ' 예배 합계 ' + days.length + '번 중 ' + st.came + '번 출석 · ' + esc(days[0].slice(5, 10).replace('-', '/')) + '부터'
      : '아직 모인 예배가 없습니다';
    return '<div class="att-person" style="padding:10px 0;border-top:1px solid #E6E5E1">' +
      '<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><b>' + esc(name) + '</b>' +
        (isPastor ? '<span style="font-size:.72rem;border:1px solid #111111;border-radius:999px;padding:0 7px;color:#111111">담임목사 · 기준</span>' : '') +
        '<span class="att-total" style="margin-left:auto;white-space:nowrap"><span style="font-size:.78rem;color:#8A8A86">전체 </span><span style="font-size:1.1rem;font-weight:800;color:#111111">' + st.rate + '%</span></span></div>' +
      kindRows +
      '<div class="att-sum" style="font-size:.78rem;color:#8A8A86;margin-top:8px">' + sumLine + '</div>' +
      (days.length ? attMonthChart(st, days[0].slice(0, 7), today.slice(0, 7), '예배') : '') +
      (detailRows.length ? detailsBox('상세 보기 — 출석 횟수·예배별 날짜', attNumbers(st, '번') + attDetail(detailRows)) : '') + '</div>';
  }
  /* 예배 종류별 출석 횟수와 날짜 표 (최근 것부터) */
  var ATT_KINDS = ['주일 1부', '주일 2부', '주일 예배', '수요기도회', '새벽기도회', '성탄 감사예배', '송구영신예배', '주일학교'];
  function attDetail(rows) {
    if (!rows.length) return '';
    var by = {}; rows.forEach(function (r) { (by[r.service] = by[r.service] || []).push(r.att_date); });
    var kinds = ATT_KINDS.filter(function (k) { return by[k]; }).concat(Object.keys(by).filter(function (k) { return ATT_KINDS.indexOf(k) < 0; }));
    var trs = kinds.map(function (k) {
      var ds = by[k].slice().sort().reverse();
      var chips = ds.map(function (d) { return '<span style="display:inline-block;margin:0 4px 4px 0;padding:1px 7px;border-radius:999px;background:#F6F5F2;font-size:.78rem">' + esc(d.slice(5).replace('-', '/')) + '</span>'; }).join('');
      return '<tr><td style="padding:6px 8px;white-space:nowrap;vertical-align:top;font-weight:600">' + esc(k) + '</td>' +
        '<td style="padding:6px 8px;white-space:nowrap;vertical-align:top;text-align:right"><b>' + ds.length + '</b>번</td>' +
        '<td style="padding:6px 8px">' + chips + '</td></tr>';
    }).join('');
    return '<table style="width:100%;border-collapse:collapse;margin-top:6px;font-size:.88rem">' + trs + '</table>';
  }
  /* 나의 출석 — 나와 배우자만. 자녀는 아래 '자녀들의 교회생활', 학생 계정은 '나의 주일학교' 에 있다 */
  function loadAttendance(me) {
    var box = document.getElementById('myAttend'); if (!box) return;
    var card = function (body) { box.innerHTML = '<div class="form-card" style="padding:16px 18px;"><h3 style="margin:0 0 6px;font-size:1rem;color:var(--accent,#111111);">나의 출석</h3>' + body + '</div>'; };
    card('<p class="qt-empty" style="margin:0">불러오는 중…</p>');
    var people = [];
    if (me.memberKey) people.push({ key: me.memberKey, name: me.memberName || '나' });
    if (me.spouseKey) people.push({ key: me.spouseKey, name: me.spouse || '배우자' });
    ssContext().then(function (ctx) {
      if (isSsStudent(ctx)) { box.innerHTML = ''; return null; }
      if (!people.length) { card('<p class="qt-empty" style="margin:0">교적이 연결되면 출석이 여기에 보입니다.</p>'); return null; }
      var inList = people.map(function (x) { return '"' + String(x.key).replace(/"/g, '') + '"'; }).join(',');
      return Promise.all([brFetch('attendance?select=att_date,service,member_key,late,late_min&member_key=in.(' + encodeURIComponent(inList) + ')&order=att_date.desc&limit=2000'), attBasis()]);
    }).then(function (res) {
      if (!res || !res[0]) return;
      var rows = res[0], basis = res[1], pk = (basis && basis.pastor) || [];
      var body = people.map(function (x) {
        var mine = rows.filter(function (r) { return r.member_key === x.key; });
        return basis ? attPersonBasis(x.name, mine, basis, pk.indexOf(x.key) >= 0) : attPerson(x.name, mine);
      }).join('');
      card('<p style="margin:0 0 4px;font-size:.82rem;color:#8A8A86">예배 시간에 홈페이지 첫 화면의 <b>오늘의 예배</b> 단추를 누르면 출석이 됩니다.' + (people.length > 1 ? ' 나와 배우자의 출석입니다.' : '') +
        (basis ? ' 출석률은 새벽기도회·수요기도회·주일 낮 예배를 따로 셉니다 — 그 예배가 모인 횟수(모든 예배를 인도하시는 담임목사님의 출석)가 기준(100%)입니다.' : '') + '</p>' + body);
    }).catch(function () { card('<p class="qt-empty" style="margin:0">출석을 읽지 못했습니다.</p>'); });
  }
  /* 관리자: 최근 5주 예배별 출석 수 */
  function loadAttendanceAdmin(box) {
    var u = typeof sbUser === 'function' ? sbUser() : null; if (!u || !u.id) return;
    brFetch('admins?uid=eq.' + u.id + '&select=uid').then(function (a) {
      if (!a || !a.length) return null;
      var to = new Date(), from = new Date(); from.setDate(from.getDate() - 35);
      return brFetch('rpc/attendance_report', { method: 'POST', body: JSON.stringify({ p_from: attYmd(from), p_to: attYmd(to) }) });
    }).then(function (rows) {
      if (!rows) return;
      var byDate = {}; rows.forEach(function (r) { (byDate[r.att_date] = byDate[r.att_date] || []).push(r); });
      var html = Object.keys(byDate).sort().reverse().map(function (d) {
        var cells = byDate[d].map(function (r) { return esc(r.service) + ' <b>' + r.total + '</b>명'; }).join(' · ');
        return '<tr><td style="padding:4px 8px;white-space:nowrap">' + esc(d.slice(5).replace('-', '/')) + '</td><td style="padding:4px 8px">' + cells + '</td></tr>';
      }).join('');
      var div = document.createElement('div'); div.className = 'form-card'; div.style.cssText = 'padding:16px 18px;';
      div.innerHTML = '<h3 style="margin:0 0 8px;font-size:1rem;color:var(--accent,#111111);">출석 통계 <span style="font-size:.78rem;color:#82817E;font-weight:400">관리자 · 최근 5주</span></h3>' +
        (html ? '<table style="width:100%;border-collapse:collapse;font-size:.9rem">' + html + '</table>' : '<p class="qt-empty" style="margin:0">아직 출석 기록이 없습니다.</p>');
      box.appendChild(div);
      loadSsYear(box);
    }).catch(function () {});
  }
  /* 관리자: 올해 주일학교 어린이별 출석 (주일학교가 모인 날 기준) */
  function loadSsYear(box) {
    var yr = new Date().getFullYear();
    brFetch('attendance?select=att_date,member_key,member_name,late&service=eq.' + encodeURIComponent('주일학교') + '&att_date=gte.' + yr + '-01-01&order=att_date.asc&limit=5000').then(function (rows) {
      if (!rows || !rows.length) return;
      var days = {}, kids = {};
      rows.forEach(function (r) {
        days[r.att_date] = 1;
        var k = kids[r.member_key] || (kids[r.member_key] = { name: r.member_name || r.member_key.split('|')[0], n: 0, late: 0 });
        k.n++; if (r.late) k.late++;
      });
      var held = Object.keys(days).length, list = Object.keys(kids).map(function (k) { return kids[k]; }).sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name, 'ko'); });
      var avg = Math.round(rows.length / held * 10) / 10;
      var trs = list.map(function (k) {
        var pct = Math.round(k.n / held * 100);
        return '<tr><td style="padding:4px 8px;white-space:nowrap">' + esc(k.name) + '</td><td style="padding:4px 8px;text-align:right;white-space:nowrap">' + k.n + '/' + held + '</td>' +
          '<td style="padding:4px 8px;width:45%"><div style="background:#F3F2EF;border-radius:2px;height:10px"><div style="width:' + pct + '%;height:10px;border-radius:2px;background:#111111"></div></div></td>' +
          '<td style="padding:4px 8px;text-align:right;font-weight:700">' + pct + '%</td></tr>';
      }).join('');
      var div = document.createElement('div'); div.className = 'form-card'; div.style.cssText = 'padding:16px 18px;margin-top:12px';
      div.innerHTML = '<h3 style="margin:0 0 6px;font-size:1rem;color:var(--accent,#111111);">' + yr + '년 주일학교 출석 <span style="font-size:.78rem;color:#82817E;font-weight:400">관리자</span></h3>' +
        '<p style="margin:0 0 8px;font-size:.85rem;color:#555451">모인 주일 ' + held + '번 · 어린이 ' + list.length + '명 · 주일마다 평균 ' + avg + '명 · 기록 ' + Object.keys(days).sort()[0].slice(5).replace('-', '/') + '부터</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:.9rem">' + trs + '</table>';
      box.appendChild(div);
    }).catch(function () {});
  }

  /* ================= 나의 성경읽기 (구속사 365 · 우리말성경) ================= */
  var BR = { rows: [], readers: null };   // rows: [{day_no, done_at}] (본인 진도)
  function brFetch(path, opt) {
    var url = window.SUPABASE_URL, ak = window.SUPABASE_ANON_KEY, tok = (window.WPF && WPF.token && WPF.token());
    if (!url || !ak || !tok) return Promise.reject(new Error('no-auth'));
    var o = opt || {};
    var h = { apikey: ak, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
    if (o.headers) { for (var k in o.headers) h[k] = o.headers[k]; }
    o.headers = h;
    return fetch(url + '/rest/v1/' + path, o).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(t || ('HTTP ' + r.status)); });
      return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }
  function brP2(n) { return String(n).padStart(2, '0'); }
  function brDayKey(dt) { return dt.getFullYear() + '-' + brP2(dt.getMonth() + 1) + '-' + brP2(dt.getDate()); }
  // 연속일: 읽은 '날짜'가 오늘(또는 오늘 아직 안 읽었으면 어제)부터 며칠 이어졌는지
  function brStreak(rows) {
    var days = {};
    rows.forEach(function (r) { var d = new Date(r.done_at); if (!isNaN(d)) days[brDayKey(d)] = 1; });
    var cur = new Date(), n = 0;
    if (!days[brDayKey(cur)]) cur.setDate(cur.getDate() - 1);   // 오늘 미체크는 아직 끊긴 게 아님
    while (days[brDayKey(cur)]) { n++; cur.setDate(cur.getDate() - 1); }
    return n;
  }
  // 완주 예상일: 시작일부터의 평균 속도(일차/일)로 남은 분량을 나눔
  function brEta(rows) {
    if (rows.length < 3 || rows.length >= 365) return '';
    var first = Infinity;
    rows.forEach(function (r) { var t = new Date(r.done_at).getTime(); if (t && t < first) first = t; });
    if (!isFinite(first)) return '';
    var elapsed = Math.max(1, (Date.now() - first) / 86400000);
    var rate = rows.length / elapsed;
    if (!(rate > 0)) return '';
    var eta = new Date(Date.now() + Math.ceil((365 - rows.length) / rate) * 86400000);
    return eta.getFullYear() + '.' + brP2(eta.getMonth() + 1) + '.' + brP2(eta.getDate());
  }
  function loadBibleReading(me) {
    var el = document.getElementById('bibleRead'); if (!el) return;
    if (!window.BIBLE_PLAN) { el.innerHTML = ''; return; }
    var head = '<div class="form-card" style="padding:16px 18px"><h3 style="margin:0 0 10px;font-size:1rem;color:var(--accent,#111111)">나의 성경읽기 <span style="font-weight:400;font-size:.76rem;color:#A7A6A3">구속사 365 · 우리말성경</span></h3>';
    el.innerHTML = head + '<p class="qt-loading">불러오는 중…</p></div>';
    var uid = sbUser() && sbUser().id;
    if (!uid) { el.innerHTML = head + '<p style="color:#A7A6A3;font-size:.88rem;margin:0">성경읽기 진도를 불러오지 못했습니다.</p></div>'; return; }
    // 반드시 본인(user_id) 것만 조회 — 관리자는 RLS상 전체 bible_reading을 읽을 수 있어, 필터가 없으면
    // 다른 성도의 체크가 섞여 '내 진도'처럼 잘못 표시된다.
    Promise.all([
      brFetch('bible_reading?select=day_no,done_at&user_id=eq.' + uid + '&order=day_no'),
      brFetch('rpc/bible_readers_count', { method: 'POST', body: '{}' }).catch(function () { return null; })
    ]).then(function (rs) {
      BR.rows = rs[0] || []; BR.readers = rs[1];
      paintBibleCard(el, head);
    }).catch(function (e) {
      var m = (e && e.message) || '';
      el.innerHTML = head + (/42P01|does not exist|schema cache|Could not find/i.test(m)
        ? '<p style="color:#A7A6A3;font-size:.88rem;margin:0">성경읽기 표가 아직 준비되지 않았습니다 — 관리자가 supabase/bible_reading.sql 을 실행하면 열립니다.</p>'
        : '<p style="color:#A7A6A3;font-size:.88rem;margin:0">성경읽기 진도를 불러오지 못했습니다.</p>') + '</div>';
    });
  }
  function paintBibleCard(el, head) {
    var P = window.BIBLE_PLAN, rows = BR.rows;
    var done = {}; rows.forEach(function (r) { done[r.day_no] = 1; });
    var cnt = rows.length, next = 0;
    for (var i = 1; i <= 365; i++) { if (!done[i]) { next = i; break; } }
    var pct = Math.round(cnt / 365 * 100);
    var day = next ? P.days[next - 1] : null;
    var streak = brStreak(rows), eta = brEta(rows);
    var meta = [];
    if (streak > 0) meta.push('연속 ' + streak + '일');
    if (eta) meta.push('이 속도면 <b>' + eta + '</b> 완주');
    if (BR.readers != null && BR.readers > 0) meta.push('함께 읽는 성도 <b>' + BR.readers + '명</b>');
    el.innerHTML = head +
      '<div style="display:flex;justify-content:space-between;align-items:center;font-size:.84rem;color:#6D6C69;margin-bottom:6px"><span>' + cnt + ' / 365일</span><b style="color:var(--accent,#111111)">' + pct + '%</b></div>' +
      '<div style="background:#FAF9F6;border-radius:2px;height:10px;overflow:hidden;margin-bottom:12px"><div style="width:' + pct + '%;height:100%;background:#111111"></div></div>' +
      (day
        ? '<div style="background:#f6f9f3;border:1px solid #e2e8da;border-radius:2px;padding:12px 14px;margin-bottom:12px">' +
          '<div style="font-size:.76rem;color:#5b7a52;font-weight:700;margin-bottom:3px">오늘의 읽기 · Day ' + day.d + '</div>' +
          '<div style="font-size:.8rem;color:#898885;margin-bottom:4px">' + esc(P.themes[day.t]) + '</div>' +
          '<div style="font-size:1.06rem;font-weight:700;color:var(--accent,#111111)">' + esc(day.r) + '</div>' +
          (window.BIBLE_NOTES && window.BIBLE_NOTES.days[day.d - 1]
            ? '<div style="margin-top:9px;padding-top:9px;border-top:1px dashed #d9e2d2;font-size:.87rem;line-height:1.75;color:#3f5240">' + esc(window.BIBLE_NOTES.days[day.d - 1]) + '</div>'
            : '') +
          '</div>'
        : '<div style="background:#f0f7ef;border:1px solid #d8e8d4;border-radius:2px;padding:14px;text-align:center;margin-bottom:12px;font-weight:700;color:#111111">365일 완주</div>') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:' + (meta.length ? '10px' : '0') + '">' +
      (day
        ? '<button type="button" id="brRead" style="padding:9px 18px;border:0;border-radius:2px;background:var(--accent,#111111);color:#fff;font:inherit;font-weight:700;cursor:pointer">본문 읽기</button>' +
          '<button type="button" class="btn btn-line" id="brDone" style="padding:8px 16px">✓ 읽기 완료</button>'
        : '') +
      '<button type="button" class="btn btn-line" id="brTable" style="padding:8px 16px">전체 표</button></div>' +
      (meta.length ? '<div style="font-size:.8rem;color:#898885">' + meta.join(' · ') + '</div>' : '') +
      '</div>';
    var rd = el.querySelector('#brRead'), dn = el.querySelector('#brDone'), tb = el.querySelector('#brTable');
    if (rd) rd.onclick = function () { brReadingModal(day, function () { brCheck(day.d, el, head); }); };
    if (dn) dn.onclick = function () { brCheck(day.d, el, head); };
    if (tb) tb.onclick = function () { brTableModal(el, head); };
  }
  function brCheck(dayNo, el, head) {
    if (BR.rows.some(function (r) { return r.day_no === dayNo; })) return;
    brFetch('bible_reading', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ day_no: dayNo }) })
      .then(function () { BR.rows.push({ day_no: dayNo, done_at: new Date().toISOString() }); paintBibleCard(el, head); })
      .catch(function (e) {
        if (/duplicate|23505/i.test((e && e.message) || '')) { BR.rows.push({ day_no: dayNo, done_at: new Date().toISOString() }); paintBibleCard(el, head); return; }
        alert('저장 실패: ' + ((e && e.message) || '네트워크 오류'));
      });
  }
  function brUncheck(dayNo) {
    return brFetch('bible_reading?day_no=eq.' + dayNo, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
      .then(function () { BR.rows = BR.rows.filter(function (r) { return r.day_no !== dayNo; }); });
  }
  function brLoadUrm() {
    if (window.BIBLE_URM) return Promise.resolve(window.BIBLE_URM);
    return fetch('data/bible-urm.json?v=20260729').then(function (r) { if (!r.ok) throw new Error('성경 본문을 불러오지 못했습니다'); return r.json(); })
      .then(function (d) { window.BIBLE_URM = d; return d; });
  }
  // 브라우저 내장 음성 중 가장 자연스러운 한국어 목소리 선택(AI·비용 없이 즉시 재생)
  function brBestVoice() {
    var vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
    var ko = vs.filter(function (v) { return /^ko/i.test(v.lang || ''); });
    function score(v) {
      var n = (v.name || '').toLowerCase();
      if (/google/.test(n)) return 4;                                   // 크롬 '구글 한국어' — 가장 자연스러움
      if (/natural|neural|premium|enhanced|yuna|sora|heami|siri/.test(n)) return 3;
      if (!v.localService) return 2;                                    // 온라인 음성이 대체로 더 자연스러움
      return 1;
    }
    ko.sort(function (a, b) { return score(b) - score(a); });
    return ko[0] || null;
  }
  // 본문 읽기(우리말성경) — 듣기(절 따라 하이라이트) + 하단 [읽기 완료]까지 한 흐름
  function brReadingModal(day, onDone) {
    var P = window.BIBLE_PLAN;
    var ttsOk = !!window.speechSynthesis;
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(23,17,12,.55);z-index:9600;display:flex;align-items:flex-start;justify-content:center;padding:20px 12px;overflow:auto';
    ov.innerHTML = '<div style="background:#fff;border-radius:2px;max-width:720px;width:100%;padding:16px 18px;box-shadow:0 24px 60px rgba(0,0,0,.32);display:flex;flex-direction:column;max-height:calc(100vh - 28px);max-height:calc(100dvh - 28px)">' +
      '<div style="flex:0 0 auto;display:flex;justify-content:space-between;align-items:flex-start;gap:10px"><div style="min-width:0">' +
      '<div style="font-size:.76rem;color:#5b7a52;font-weight:700">Day ' + day.d + ' · ' + esc(P.themes[day.t]) + '</div>' +
      '<h3 style="margin:4px 0 0;color:var(--accent,#111111);font-family:var(--font, sans-serif)">' + esc(day.r) + ' <span style="font-size:.72rem;color:#A7A6A3;font-weight:400">우리말성경</span></h3></div>' +
      '<div style="display:flex;gap:6px;flex:0 0 auto">' +
      '<button class="btn btn-line" id="brm_ai" style="padding:4px 12px;white-space:nowrap">음성듣기</button>' +
      '<button class="btn btn-line" id="brm_close" style="padding:4px 12px;white-space:nowrap">닫기</button></div></div>' +
      '<div id="brm_scroll" style="flex:1 1 auto;overflow-y:auto;min-height:0;-webkit-overflow-scrolling:touch;margin-top:6px">' +
      (function () {   // 구속사 파노라마: 지금 성경 전체 이야기의 어디쯤을 읽고 있는지 + 오늘 본문의 의미
        var N = window.BIBLE_NOTES; if (!N) return '';
        var t = N.themes[day.t] || '', dn = N.days[day.d - 1] || '';
        return '<div style="background:#FCFBF8;border:1px solid #F4F3F0;border-radius:2px;padding:12px 14px">' +
          '<div style="font-size:.74rem;font-weight:700;color:#646360;margin-bottom:5px">구속사 파노라마 · 주제 ' + (day.t + 1) + '/38</div>' +
          (t ? '<div style="font-size:.84rem;line-height:1.75;color:#585754">' + esc(t) + '</div>' : '') +
          (dn ? '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #E0DFDC;font-size:.86rem;line-height:1.75;color:#3f5240">' + esc(dn) + '</div>' : '') +
          '</div>';
      })() +
      '<div id="brm_body" style="margin-top:14px;line-height:1.95;font-size:1.02rem;font-family:var(--font, sans-serif);color:#1B1A17"><p class="qt-loading">본문을 불러오는 중…</p></div>' +
      '</div>' +
      (onDone ? '<div style="flex:0 0 auto;margin-top:12px;text-align:center"><button type="button" id="brm_done" style="padding:10px 28px;border:0;border-radius:2px;background:var(--accent,#111111);color:#fff;font:inherit;font-weight:700;cursor:pointer">✓ 읽기 완료</button></div>' : '') +
      '</div>';
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';

    // ── 성경 듣기: 브라우저 내장 음성(비용·생성 대기 없음). 절 단위로 끊어 읽어 호흡이 자연스럽고,
    //    읽는 절을 하이라이트+자동 스크롤. 절을 누르면 그 절부터 듣는다. 절 번호는 읽지 않음.
    var tts = { on: false, gen: 0, idx: 0, items: [], btn: null };
    var TTS_LSK = 'wpBibleTtsPos';   // 멈춘 위치 저장(일차별) → 다음에 이어 듣기
    function savePos() {
      try {
        if (tts.idx > 0 && tts.idx < tts.items.length) localStorage.setItem(TTS_LSK, JSON.stringify({ d: day.d, i: tts.idx }));
        else { var sv = JSON.parse(localStorage.getItem(TTS_LSK) || 'null'); if (sv && sv.d === day.d) localStorage.removeItem(TTS_LSK); }
      } catch (e) { }
    }
    function ttsBtnLabel() { if (tts.btn) tts.btn.textContent = tts.idx > 0 ? '이어 듣기' : '듣기'; }
    function ttsHi(el, on) { if (el) { el.style.background = on ? 'rgba(249,222,116,.5)' : ''; el.style.borderRadius = on ? '6px' : ''; } }
    function ttsStop(finished) {
      tts.gen++; tts.on = false;
      if (tts.items[tts.idx]) ttsHi(tts.items[tts.idx].el, false);
      try { speechSynthesis.cancel(); } catch (e) { }
      if (finished) tts.idx = 0;   // 끝까지 들었으면 처음으로
      savePos();
      ttsBtnLabel();
    }
    function ttsSpeakFrom(i) {
      if (typeof aiStop === 'function') { try { aiStop(); } catch (e) { } }   // 브라우저 듣기 시작 시 AI 재생 정지
      tts.gen++; var myGen = tts.gen;
      try { speechSynthesis.cancel(); } catch (e) { }
      if (tts.items[tts.idx]) ttsHi(tts.items[tts.idx].el, false);
      tts.on = true; tts.idx = i;
      if (tts.btn) tts.btn.textContent = '⏸ 멈춤';
      (function next() {
        if (!tts.on || myGen !== tts.gen) return;
        if (tts.idx >= tts.items.length) { ttsStop(true); return; }
        var it = tts.items[tts.idx];
        ttsHi(it.el, true);
        try { it.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { }
        var u = new SpeechSynthesisUtterance(it.text);
        u.lang = 'ko-KR'; var v = brBestVoice(); if (v) u.voice = v;
        u.rate = 0.95; u.pitch = 1.0;                       // 살짝 느리게 — 낭독 톤
        u.onend = function () { if (myGen !== tts.gen) return; ttsHi(it.el, false); tts.idx++; savePos(); next(); };
        u.onerror = function () { if (myGen !== tts.gen) return; ttsHi(it.el, false); tts.idx++; next(); };
        try { speechSynthesis.speak(u); } catch (e) { ttsStop(); }
      })();
    }

    // ── AI 음성(교회 서버 낭독): 장별 MP3(bible-<책번호>-<장>.mp3)를 순서대로 재생 ──
    var R2B = (window.R2_UPLOAD_URL || 'https://church-files.kds08200820.workers.dev').replace(/\/$/, '') + '/f/bible/';
    var aiChaps = [];
    (day.refs || []).forEach(function (rf) {
      var bid = Object.keys(P.names).indexOf(rf[0]) + 1;
      for (var c = rf[1]; c <= rf[2]; c++) aiChaps.push({ name: P.names[rf[0]] || rf[0], ch: c, url: R2B + 'bible-' + bid + '-' + c + '.mp3' });
    });
    var aiBtn = ov.querySelector('#brm_ai'), aiStarted = false, aiIdx = 0;
    // 플레이어 바(진행 슬라이더 + 장 이동) — 헤더 아래, 본문 위에 삽입
    var pl = document.createElement('div');
    pl.style.cssText = 'flex:0 0 auto;display:none;margin-top:8px;background:#eef4ee;border:1px solid #cfe0cf;border-radius:2px;padding:9px 12px';
    pl.innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:7px">' +
      '<button type="button" class="btn btn-line" id="brm_prev" style="padding:2px 10px">⏮</button>' +
      '<div id="brm_plabel" style="flex:1;text-align:center;font-weight:700;color:#111111;font-size:.92rem">–</div>' +
      '<button type="button" class="btn btn-line" id="brm_next" style="padding:2px 10px">⏭</button></div>' +
      '<audio id="brm_audio" controls preload="metadata" style="width:100%;height:38px"></audio>';
    var scrollRef = ov.querySelector('#brm_scroll');   // 재생바는 스크롤 영역 밖(헤더 아래 고정) — 본문만 스크롤
    if (scrollRef && scrollRef.parentNode) scrollRef.parentNode.insertBefore(pl, scrollRef);
    var audioEl = pl.querySelector('#brm_audio'), plabel = pl.querySelector('#brm_plabel');
    function setBtn(t) { if (aiBtn) aiBtn.textContent = t; }
    function aiStop() { aiStarted = false; try { audioEl.pause(); } catch (e) { } pl.style.display = 'none'; setBtn('음성듣기'); }   // 모달 닫을 때만 완전 정지
    function playChap(i) {
      if (i < 0) i = 0;
      if (i >= aiChaps.length) { try { audioEl.pause(); } catch (e) { } setBtn('다시 듣기'); return; }   // 전체 끝
      aiIdx = i; var c = aiChaps[i];
      plabel.textContent = c.name + ' ' + c.ch + '장  (' + (i + 1) + '/' + aiChaps.length + ')';
      audioEl.src = c.url;
      audioEl.play().catch(function () { });
    }
    // 한 장이 끝나면 다음 장 자동 재생(위치 이어감). 마지막 장이면 '다시 듣기'로.
    audioEl.addEventListener('ended', function () { if (aiIdx < aiChaps.length - 1) playChap(aiIdx + 1); else setBtn('다시 듣기'); });
    audioEl.addEventListener('error', function () { if (aiStarted && aiIdx < aiChaps.length - 1) playChap(aiIdx + 1); });   // 없는 장 자동 건너뜀
    audioEl.addEventListener('play', function () { setBtn('⏸ 멈춤'); });     // 네이티브 컨트롤과 헤더 버튼 라벨 동기화
    audioEl.addEventListener('pause', function () { if (aiStarted && !audioEl.ended) setBtn('▶ 이어듣기'); });
    pl.querySelector('#brm_prev').onclick = function () { if (aiStarted) playChap(aiIdx - 1); };
    pl.querySelector('#brm_next').onclick = function () { if (aiStarted) playChap(aiIdx + 1); };
    if (aiBtn) aiBtn.onclick = function () {
      if (!aiStarted) {   // 최초 시작
        if (!aiChaps.length) { alert('본문 정보를 찾을 수 없습니다.'); return; }
        setBtn('⏳ 확인 중…');
        fetch(aiChaps[0].url, { method: 'GET', headers: { Range: 'bytes=0-1' } }).then(function (r) {
          if (r.status !== 200 && r.status !== 206) { setBtn('음성듣기'); alert('이 본문의 AI 음성이 아직 준비되지 않았습니다.'); return; }
          aiStarted = true; pl.style.display = 'block'; playChap(0);
        }).catch(function () { setBtn('음성듣기'); alert('AI 음성을 불러오지 못했습니다.'); });
        return;
      }
      // 이미 재생 세션 중: 재생/일시정지 토글(위치 유지). 다 들었으면 처음부터.
      if (audioEl.ended) { playChap(0); return; }
      if (audioEl.paused) audioEl.play().catch(function () { }); else audioEl.pause();
    };

    function closeDom() { ttsStop(); aiStop(); ov.remove(); document.body.style.overflow = ''; }
    if (window.ModalNav) window.ModalNav.open(closeDom);
    function close() { if (window.ModalNav && window.ModalNav.close()) return; closeDom(); }
    ov.querySelector('#brm_close').onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    var doneBtn = ov.querySelector('#brm_done');
    if (doneBtn) doneBtn.onclick = function () { close(); if (onDone) onDone(); };

    brLoadUrm().then(function (B) {
      var html = '';
      (day.refs || []).forEach(function (ref) {
        var ab = ref[0], book = B[ab] || [];
        for (var c = ref[1]; c <= ref[2]; c++) {
          var verses = book[c - 1] || [];
          html += '<h4 class="brm-h" style="margin:20px 0 8px;color:var(--accent,#111111);font-size:1.05rem;border-bottom:1px solid #F9F8F5;padding-bottom:6px">' + esc((P.names[ab] || ab) + ' ' + c + (ab === '시' ? '편' : '장')) + '</h4>' +
            verses.map(function (v, i) { return '<p class="brm-v" style="margin:0 0 6px"><sup style="color:#BBBAB7;font-size:.72rem;margin-right:4px">' + (i + 1) + '</sup>' + esc(v) + '</p>'; }).join('');
        }
      });
      var body = ov.querySelector('#brm_body');
      if (!body) return;
      body.innerHTML = html || '<p style="color:#A33A2A">본문 데이터를 찾지 못했습니다.</p>';
      if (!ttsOk || !html) return;
      // 듣기 목록: 장 제목 + 각 절(절 번호 sup 제외한 본문만 읽음)
      tts.items = [];
      Array.prototype.forEach.call(body.querySelectorAll('.brm-h, .brm-v'), function (el) {
        var text = '';
        if (el.classList.contains('brm-h')) text = el.textContent;
        else Array.prototype.forEach.call(el.childNodes, function (n) { if (n.nodeName !== 'SUP') text += n.textContent; });
        text = String(text || '').trim();
        if (text) tts.items.push({ el: el, text: text });
      });
      // 지난번에 멈춘 절이 있으면 그 자리에서 이어 듣기
      try {
        var sv = JSON.parse(localStorage.getItem(TTS_LSK) || 'null');
        if (sv && sv.d === day.d && sv.i > 0 && sv.i < tts.items.length) tts.idx = sv.i;
      } catch (e) { }
      tts.btn = ov.querySelector('#brm_tts');
      ttsBtnLabel();
      if (tts.btn) tts.btn.onclick = function () { if (tts.on) ttsStop(); else ttsSpeakFrom(tts.idx < tts.items.length ? tts.idx : 0); };
      // (절-탭 브라우저 음성은 제거됨 — 낭독은 상단 '음성듣기'(AI)로 통일)
      // 일부 브라우저는 목소리 목록이 늦게 로드됨 — 미리 한 번 불러 캐시
      if (speechSynthesis.getVoices && !speechSynthesis.getVoices().length && 'onvoiceschanged' in speechSynthesis) {
        speechSynthesis.onvoiceschanged = function () { speechSynthesis.onvoiceschanged = null; };
      }
    }).catch(function (e) { var body = ov.querySelector('#brm_body'); if (body) body.innerHTML = '<p style="color:#A33A2A">' + esc((e && e.message) || '오류') + '</p>'; });
  }
  // 전체 표: 38개 구속사 주제별 아코디언 + 일차 체크(해제 가능) + 본문 열기
  function brTableModal(cardEl, head) {
    var P = window.BIBLE_PLAN;
    var done = {}; BR.rows.forEach(function (r) { done[r.day_no] = 1; });
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(23,17,12,.55);z-index:9550;display:flex;align-items:flex-start;justify-content:center;padding:20px 12px;overflow:auto';
    var groups = P.themes.map(function (t, ti) {
      var days = P.days.filter(function (d) { return d.t === ti; });
      var dn = days.filter(function (d) { return done[d.d]; }).length;
      var rowsH = days.map(function (d) {
        return '<div style="display:flex;align-items:center;gap:9px;padding:7px 4px;border-top:1px solid #FBFAF7">' +
          '<input type="checkbox" class="br-ck" data-d="' + d.d + '"' + (done[d.d] ? ' checked' : '') + ' style="width:17px;height:17px;flex:0 0 auto;cursor:pointer">' +
          '<span style="flex:0 0 56px;font-size:.78rem;color:#A7A6A3">Day ' + d.d + '</span>' +
          '<span style="flex:1;font-size:.9rem;color:#1B1A17">' + esc(d.r) + '</span>' +
          '<button type="button" class="br-open" data-d="' + d.d + '" title="본문 읽기" style="border:1px solid #F4F3F0;background:#fff;border-radius:2px;padding:3px 8px;cursor:pointer;font-size:.8rem"></button>' +
          '</div>';
      }).join('');
      return '<details' + (days.some(function (d) { return !done[d.d]; }) && dn > 0 ? ' open' : '') + ' style="border:1px solid #F7F6F3;border-radius:2px;margin-bottom:8px;background:#fff">' +
        '<summary style="cursor:pointer;padding:10px 12px;font-weight:700;color:var(--accent,#111111);font-size:.9rem;list-style-position:inside">' + (ti + 1) + '. ' + esc(t) +
        ' <span class="br-gcnt" data-ti="' + ti + '" style="font-weight:400;color:' + (dn === days.length ? '#555555' : '#A7A6A3') + ';font-size:.78rem">' + (dn === days.length ? '✓ 완료' : dn + '/' + days.length + '일') + '</span></summary>' +
        '<div style="padding:2px 12px 10px">' +
        (window.BIBLE_NOTES && window.BIBLE_NOTES.themes[ti]
          ? '<div style="margin:4px 0 8px;padding:9px 11px;background:#FCFBF8;border-radius:2px;font-size:.8rem;line-height:1.7;color:#585754">' + esc(window.BIBLE_NOTES.themes[ti]) + '</div>'
          : '') +
        rowsH + '</div></details>';
    }).join('');
    ov.innerHTML = '<div style="background:#FDFCF9;border-radius:2px;max-width:720px;width:100%;padding:20px 18px;box-shadow:0 24px 60px rgba(0,0,0,.32)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><h3 style="margin:0;color:var(--accent,#111111)">구속사 성경읽기 365 <span id="brt_cnt" style="font-size:.84rem;color:#A7A6A3;font-weight:600">' + BR.rows.length + '/365</span></h3><button class="btn btn-line" id="brt_close" style="padding:4px 12px">닫기</button></div>' +
      '<p style="margin:0 0 12px;font-size:.76rem;color:#A7A6A3">체크하면 <b>바로 저장</b>되고, 체크를 해제하면 <b>삭제</b>됩니다(별도 저장 버튼이 필요 없어요) · 를 누르면 우리말성경 본문이 열립니다</p>' +
      '<div style="max-height:64vh;overflow:auto"><div id="brt_cov"></div>' + groups + '</div></div>';
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    function closeDom() { ov.remove(); document.body.style.overflow = ''; paintBibleCard(cardEl, head); }   // 닫을 때 카드 갱신
    if (window.ModalNav) window.ModalNav.open(closeDom);
    function close() { if (window.ModalNav && window.ModalNav.close()) return; closeDom(); }
    ov.querySelector('#brt_close').onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });

    // ── 성경 전체 커버리지: 66권 각각 몇 장을 읽었는지 한눈에(권별 읽은 장/전체 장) ──
    var ORDER_OT = ['창', '출', '레', '민', '신', '수', '삿', '룻', '삼상', '삼하', '왕상', '왕하', '대상', '대하', '스', '느', '에', '욥', '시', '잠', '전', '아', '사', '렘', '애', '겔', '단', '호', '욜', '암', '옵', '욘', '미', '나', '합', '습', '학', '슥', '말'];
    var ORDER_NT = ['마', '막', '눅', '요', '행', '롬', '고전', '고후', '갈', '엡', '빌', '골', '살전', '살후', '딤전', '딤후', '딛', '몬', '히', '약', '벧전', '벧후', '요일', '요이', '요삼', '유', '계'];
    function paintCov() {
      var box = ov.querySelector('#brt_cov'); if (!box) return;
      var doneNow = {}; BR.rows.forEach(function (r) { doneNow[r.day_no] = 1; });
      var total = {}, read = {};   // 책별 장 집합 (읽기표가 성경 1189장 전체를 정확히 1회 커버함이 검증돼 있어 total=권별 전체 장수)
      P.days.forEach(function (d) {
        var isDone = doneNow[d.d];
        (d.refs || []).forEach(function (rf) {
          var ab = rf[0];
          var t = total[ab] || (total[ab] = {}), rd = read[ab] || (read[ab] = {});
          for (var c = rf[1]; c <= rf[2]; c++) { t[c] = 1; if (isDone) rd[c] = 1; }
        });
      });
      var totCh = 0, readCh = 0;
      Object.keys(total).forEach(function (ab) { totCh += Object.keys(total[ab]).length; readCh += Object.keys(read[ab] || {}).length; });
      function cells(list) {
        var doneBooks = 0;
        var html = list.map(function (ab) {
          var t = Object.keys(total[ab] || {}).length, r = Object.keys(read[ab] || {}).length;
          if (!t) return '';
          var full = r >= t; if (full) doneBooks++;
          var st = full
            ? 'background:#e7f4ea;border-color:#a9d5b3;color:#1e6b35'
            : (r > 0 ? 'background:#FAF9F6;border-color:#D5D4D1;color:#555451' : 'background:#FDFCF9;border-color:#F6F5F2;color:#B3B2AF');
          return '<div style="border:1px solid;border-radius:2px;padding:6px 4px;text-align:center;min-height:44px;display:flex;flex-direction:column;justify-content:center;gap:1px;' + st + '">' +
            '<span style="font-size:.76rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(P.names[ab] || ab) + '</span>' +
            '<span style="font-size:.68rem;font-weight:600">' + (full ? '✓ ' + t + '장' : (r > 0 ? r + '/' + t + '장' : '·')) + '</span></div>';
        }).join('');
        return { html: html, done: doneBooks };
      }
      var ot = cells(ORDER_OT), nt = cells(ORDER_NT);
      var pct = totCh ? Math.round(readCh / totCh * 100) : 0;
      box.innerHTML = '<div style="border:1px solid #F7F6F3;border-radius:2px;background:#fff;padding:12px;margin-bottom:10px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:7px">' +
        '<b style="color:var(--accent,#111111);font-size:.9rem">성경 전체 진도</b>' +
        '<span style="font-size:.78rem;color:#6D6C69">' + readCh + ' / ' + totCh + '장 · <b style="color:var(--accent,#111111)">' + pct + '%</b></span></div>' +
        '<div style="background:#FAF9F6;border-radius:2px;height:9px;overflow:hidden;margin-bottom:11px"><div style="width:' + pct + '%;height:100%;background:#111111"></div></div>' +
        '<div style="font-size:.74rem;color:#898885;font-weight:700;margin-bottom:5px">구약 <span style="color:#868582">' + ot.done + '</span>/39권 완독</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:5px;margin-bottom:11px">' + ot.html + '</div>' +
        '<div style="font-size:.74rem;color:#898885;font-weight:700;margin-bottom:5px">신약 <span style="color:#d6455a">' + nt.done + '</span>/27권 완독</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:5px">' + nt.html + '</div>' +
        '</div>';
    }
    paintCov();

    function refreshCnt() {
      var c = ov.querySelector('#brt_cnt'); if (c) c.textContent = BR.rows.length + '/365';
      paintCov();   // 체크가 바뀌면 성경 전체 진도도 함께 갱신
    }
    Array.prototype.forEach.call(ov.querySelectorAll('.br-ck'), function (ck) {
      ck.onchange = function () {
        var d = Number(ck.dataset.d);
        ck.disabled = true;
        var p = ck.checked
          ? brFetch('bible_reading', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ day_no: d }) })
              .then(function () { BR.rows.push({ day_no: d, done_at: new Date().toISOString() }); })
          : brUncheck(d);
        p.then(function () { ck.disabled = false; refreshCnt(); })
          .catch(function (e) { ck.disabled = false; ck.checked = !ck.checked; alert('저장 실패: ' + ((e && e.message) || '오류')); });
      };
    });
    Array.prototype.forEach.call(ov.querySelectorAll('.br-open'), function (b) {
      b.onclick = function () {
        var d = Number(b.dataset.d), day = P.days[d - 1];
        var already = BR.rows.some(function (r) { return r.day_no === d; });
        brReadingModal(day, already ? null : function () {
          brFetch('bible_reading', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ day_no: d }) })
            .then(function () { BR.rows.push({ day_no: d, done_at: new Date().toISOString() }); refreshCnt(); var ck = ov.querySelector('.br-ck[data-d="' + d + '"]'); if (ck) ck.checked = true; })
            .catch(function () { });
        });
      };
    });
  }

  /* ================= 나의 문서 (자료실에서 교회가 보관해 준 본인 자료) ================= */
  function loadMyDocs(me) {
    var el = document.getElementById('myDocs'); if (!el) return;
    var url = window.SUPABASE_URL, ak = window.SUPABASE_ANON_KEY, tok = (window.WPF && WPF.token && WPF.token());
    var head = '<div class="form-card" style="padding:16px 18px"><h3 style="margin:0 0 12px;font-size:1rem;color:var(--accent,#111111)">나의 문서</h3>';
    var empty = head + '<p style="color:#A7A6A3;font-size:.9rem;margin:0">아직 등록된 문서가 없습니다.</p></div>';
    if (!url || !ak || !tok) { el.innerHTML = ''; return; }
    // 본인(+배우자) 매칭키로만 조회 — 관리자여도 대시보드에선 남의 문서가 보이면 안 됨
    var keys = [me.memberKey, me.spouseKey].filter(Boolean);
    if (!keys.length) { el.innerHTML = empty; return; }
    var inlist = keys.map(function (k) { return '"' + encodeURIComponent(k) + '"'; }).join(',');
    el.innerHTML = head + '<p class="qt-loading">불러오는 중…</p></div>';
    fetch(url + '/rest/v1/member_files?select=id,member_key,category,title,file_url,file_name,doc_date,created_at&member_key=in.(' + inlist + ')&order=created_at.desc', { headers: { apikey: ak, Authorization: 'Bearer ' + tok } })
      .then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error(t || ('HTTP ' + r.status)); }); return r.json(); })
      .then(function (rows) {
        rows = (rows || []).filter(function (f) { return f.member_key === me.memberKey || !/^edu-print\.html\?done=/.test(f.file_url || ''); });   // 수료증은 본인 것만(배우자 것은 배우자 계정에서)
        if (!rows.length) { el.innerHTML = empty; return; }
        var d = function (f) { return ((String(f.doc_date || '').slice(0, 10)) || (String(f.created_at || '').slice(0, 10))).replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$1. $2. $3.'); };
        // (2026-11-11 담임목사 "분류·파일·일자가 붙어 있어 보기 불편") 표 대신 한 줄에 한 문서 — 분류 꼬리표 · 파일 이름 · 일자(오른쪽), 줄마다 구분선
        if (!document.getElementById('mdocCss')) {
          var cs = document.createElement('style'); cs.id = 'mdocCss';
          cs.textContent = '.mdoc{list-style:none;margin:0;padding:0}' +
            '.mdoc li{display:grid;grid-template-columns:7.5em 1fr auto;gap:8px 14px;align-items:center;padding:11px 2px;border-top:1px solid #EFEDE8;font-size:.9rem;line-height:1.5}' +
            '.mdoc li:first-child{border-top:0;padding-top:4px}' +
            '.mdoc-cat{justify-self:start;max-width:100%;padding:2px 10px;border-radius:999px;background:#F3F2EE;color:#5F5E5A;font-size:.76rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
            '.mdoc-name{min-width:0;overflow-wrap:anywhere;word-break:keep-all}.mdoc-name a{color:var(--accent,#111);text-decoration:underline;text-underline-offset:3px}' +
            '.mdoc-date{color:#8A8984;font-size:.82rem;white-space:nowrap;font-variant-numeric:tabular-nums}' +
            '@media (max-width:480px){.mdoc li{grid-template-columns:1fr auto;gap:4px 10px}.mdoc-cat{grid-column:1/-1}}';
          document.head.appendChild(cs);
        }
        el.innerHTML = head + '<ul class="mdoc">' +
          rows.map(function (f) {
            var name = f.file_name || f.title || '문서';
            var cell = f.file_url ? '<a href="' + esc(f.file_url) + '" target="_blank" rel="noopener noreferrer">' + esc(name) + '</a>' : esc(name);
            return '<li>' + (f.category ? '<span class="mdoc-cat">' + esc(f.category) + '</span>' : '<span></span>') + '<span class="mdoc-name">' + cell + '</span><span class="mdoc-date">' + esc(d(f)) + '</span></li>';
          }).join('') +
          '</ul></div>';
      })
      .catch(function (e) {
        var m = (e && e.message) || '';
        el.innerHTML = head + (/42P01|does not exist|schema cache|Could not find/i.test(m) ? '<p style="color:#A7A6A3;font-size:.88rem;margin:0">문서 보관함이 아직 준비되지 않았습니다.</p>' : '<p style="color:#A7A6A3;font-size:.88rem;margin:0">문서를 불러오지 못했습니다.</p>') + '</div>';
      });
  }

  // 이름 옆에 직책(profiles.role)을 붙여 표시
  function loadWelcomeName(me) {
    var el = document.getElementById('dashWelcome'); if (!el) return;
    var uid = sbUser() && sbUser().id;
    var url = window.SUPABASE_URL, ak = window.SUPABASE_ANON_KEY, tok = (window.WPF && WPF.token && WPF.token());
    if (!uid || !url || !ak || !tok) return;
    fetch(url + '/rest/v1/profiles?id=eq.' + uid + '&select=name,role', { headers: { apikey: ak, Authorization: 'Bearer ' + tok } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        var row = rows && rows[0]; if (!row) return;
        var nm = me.memberName || row.name || '';
        var disp = row.role ? (nm + ' ' + row.role) : nm;
        el.textContent = disp + '님, 환영합니다';
      })
      .catch(function () {});
  }

  /* ================= 이번 주 말씀 / 주보 (main.js 홈 위젯을 대시보드에서 직접 채움) ================= */
  // main.js는 페이지 로드 시 1회만 #homeSermon/#homeBulletin을 채우는데, 대시보드는
  // 로그인 확인 후 비동기로 이 요소들을 나중에 만들기 때문에 그 타이밍을 놓친다.
  // 그래서 같은 BULLETINS 데이터로 대시보드가 직접 채운다.
  function loadHomeSermon() {
    var el = document.getElementById('homeSermon');
    if (!el || typeof BULLETINS === 'undefined' || !BULLETINS.length) return;
    var b = typeof sermonWeeks === 'function' ? sermonWeeks()[0] : BULLETINS[0];
    el.style.cursor = 'pointer';
    el.title = '클릭해서 설교 요약 보기';
    el.innerHTML =
      '<span class="hs-date">' + b.dateLabel + ' · 주일 낮 예배</span>' +
      '<h3 class="hs-title">' + b.title + '</h3>' +
      '<p class="hs-ref">' + b.scripture + ' · ' + b.preacher + '</p>' +
      (b.quote ? '<blockquote class="hs-quote">' + b.quote + '</blockquote>' : '');
    el.onclick = function () { if (typeof openSermonSummary === 'function') openSermonSummary(0); };
  }
  function loadHomeBulletin() {
    var el = document.getElementById('homeBulletin');
    if (!el || typeof BULLETINS === 'undefined' || !BULLETINS.length) return;
    var b = BULLETINS[0];
    var orderItems = (b.order || []).map(function (o) { return '<li>' + o + '</li>'; }).join('');
    var newsItems = (b.news || []).slice(0, 3).map(function (n) { return '<li><strong>' + n.title + '</strong>' + n.detail + '</li>'; }).join('');
    el.innerHTML =
      '<div class="hb-card">' +
      '<div class="hb-hd"><span class="hb-hd-week">' + b.week + ' · 주일 낮 예배</span><span class="hb-hd-date">' + b.dateLabel + '</span></div>' +
      '<div class="hb-body">' +
      '<div class="hb-col"><p class="hb-col-title">예배 순서</p><ol class="hb-order">' + orderItems + '</ol></div>' +
      '<div class="hb-col"><p class="hb-col-title">이 주의 말씀 강해</p><ul class="hb-extra">' + (typeof weekLines === 'function' ? weekLines(b) : [b.wed, b.dawn, b.qt].filter(Boolean).map(function (x) { return '<li>' + x + '</li>'; }).join('')) + '</ul>' +
      (newsItems ? '<p class="hb-col-title">한 주의 소식</p><ul class="hb-news">' + newsItems + '</ul>' : '') +
      '</div></div>' +
      '<div class="hb-ft"><a class="btn btn-line" href="word.html#archive">주보 전체 보기 →</a></div>' +
      '</div>';
  }

  /* ================= 오늘의 큐티 (홈 화면과 동일한 카드) + 아멘 체크 ================= */
  function loadTodayQt(me) {
    var el = document.getElementById('dashQt'); if (!el) return;
    el.innerHTML = '<div class="qt-today"><p class="qt-loading">오늘의 말씀을 불러오는 중입니다…</p></div>';
    var url = window.SUPABASE_URL, ak = window.SUPABASE_ANON_KEY, t = todayStr();
    // 오늘 QT가 없으면 홈 화면처럼 가장 최근(오늘 이전) QT로 대체
    fetch(url + '/rest/v1/qt_published?select=*&sermon_date=lte.' + t + '&order=sermon_date.desc&limit=1', { headers: { apikey: ak, Authorization: 'Bearer ' + ak } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        var q = rows && rows[0];
        if (!q) { el.innerHTML = '<div class="qt-today"><p class="qt-loading">아직 등록된 큐티가 없습니다.</p></div>'; return; }
        var qDate = String(q.sermon_date || t).slice(0, 10);
        var isToday = (qDate === t);
        var dotDate = qDate.replace(/-/g, '.');
        var listenHref = (typeof godpiaUrl === 'function') ? godpiaUrl(q.scripture) : 'https://www.godpia.com/read/reading.asp';
        el.innerHTML =
          '<div class="qt-today">' +
          '<button type="button" class="qt-card-today" id="dashQtOpen">' +
          '<span class="qt-badge">' + (isToday ? '오늘의 QT · ' : '최근 QT · ') + esc(dotDate) + '</span>' +
          (q.title ? '<h3 class="qt-card-title">' + esc(q.title) + '</h3>' : '') +
          (q.scripture ? '<p class="qt-card-ref">' + esc(q.scripture) + '</p>' : '') +
          '<span class="qt-card-more">묵상 전문 읽기 →</span>' +
          '</button>' +
          '<div id="dashQtFull" hidden style="margin-top:18px"></div>' +
          '</div>' +
          '<div class="qt-listen-wrap"><button type="button" class="qt-listen-btn" id="dashTtsBtn" style="border:0;cursor:pointer;font:inherit">오늘의 말씀 듣기</button></div>';
        var opened = false;
        function renderFullOnce() {
          var full = document.getElementById('dashQtFull'); if (!full || full.dataset.loaded) return;
          full.dataset.loaded = '1';
          full.innerHTML =
            '<div class="form-card qtc-card">' +
            (q.qt_bible_text ? '<div class="qtc-bible">' + bibleVersesHTML(q.qt_bible_text) + '</div>' : '') +
            (q.content ? '<div class="qtc-head">묵상</div><div class="qtc-body">' + toParaHTML(q.content) + '</div>' : '') +
            (q.prayer ? '<div class="qtc-head">기도</div><div class="qtc-body">' + toParaHTML(q.prayer) + '</div>' : '') +
            '<div id="dashAmenBox" class="qtc-amen"></div>' +
            '</div>';
          loadAmenState(me, qDate);
        }
        /* 뒤로 가기(2026-11-11 담임목사): 묵상을 펼치거나 듣는 중에 뒤로 가기를 누르면 처음 화면으로 나가지 않고
           펼친 묵상만 닫혀 대시보드에 그대로 남는다. 펼칠 때 방문 기록을 한 칸 쌓아 두고, 뒤로 가기가 그 칸을 쓰게 한다 */
        var qtHist = false;
        function pushQt() { if (qtHist) return; try { history.pushState({ dashQt: 1 }, ''); qtHist = true; } catch (e) {} }
        function closeFull(fromBack) {
          var full = document.getElementById('dashQtFull'); opened = false; if (full) full.hidden = true;
          if (fromBack) { try { if (window.WPCTts && window.WPCTts.stop) window.WPCTts.stop(); } catch (e) {} }
          else if (qtHist) { qtHist = false; try { history.back(); } catch (e) {} }
        }
        if (window.__dashQtPop) window.removeEventListener('popstate', window.__dashQtPop);
        window.__dashQtPop = function () { if (qtHist) { qtHist = false; closeFull(true); } };
        window.addEventListener('popstate', window.__dashQtPop);
        function openFull() { var full = document.getElementById('dashQtFull'); if (!full) return; renderFullOnce(); opened = true; full.hidden = false; pushQt(); }
        document.getElementById('dashQtOpen').onclick = function () {
          if (opened) { closeFull(false); return; }
          openFull();
        };
        // 오늘의 말씀 듣기 — 누르면 본문(묵상 전문)을 자동으로 펼치고 낭독
        (function () {
          var tb = document.getElementById('dashTtsBtn'); if (!tb) return;
          if (!(window.WPCTts && window.WPCTts.supported)) { tb.style.display = 'none'; return; }
          // 낭독 텍스트는 반드시 WPCQtText(main.js 공용 조립)로 만든다.
          // 조립이 다르면 지문(sig)이 어긋나 교회 서버가 만든 음성 파일(qt-<날짜>-<sig>.wav)을
          // 영영 못 찾고 "만드는 중…" 12분 대기 후 기본 음성으로 빠진다.
          var readText = window.WPCQtText.readTextFromRow(q);
          var preText = [q.title || '', q.scripture || ''].filter(Boolean).join(' ');
          tb.onclick = function () {
            var starting = tb.textContent.indexOf('멈춤') < 0 && tb.textContent.indexOf('준비') < 0 && tb.textContent.indexOf('이어 듣기') < 0;
            if (starting) { openFull(); try { document.getElementById('dashQtFull').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }
            window.WPCTts.toggle(readText, tb, '오늘의 말씀 듣기', { date: qDate, trackEl: document.getElementById('dashQtFull'), preText: preText });
          };
        })();
      })
      .catch(function () { el.innerHTML = '<p style="color:#A33A2A;font-size:.88rem;">큐티를 불러오지 못했습니다.</p>'; });
  }
  function fetchAmenRank(t, ak, tok, url) {
    return fetch(url + '/rest/v1/rpc/qt_check_rank', {
      method: 'POST', headers: { apikey: ak, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_date: t })
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  var AMEN_MSG_FIRST = [
    '오늘 1번째 아멘을 하셨네요! 오늘 하루도 말씀 안에서 승리하세요!',
    '가장 먼저 아멘하셨어요! 오늘의 첫 열매가 되셨습니다',
    '1등으로 아멘! 부지런한 새벽이 복되다 하셨죠',
    '오늘의 첫 아멘의 주인공입니다! 은혜가 넘치는 하루 되세요'
  ];
  var AMEN_MSG_NEXT = [
    '오늘 {n}번째 아멘을 하셨네요! 축하합니다',
    '{n}번째로 함께해 주셨네요! 오늘도 은혜 충만하세요',
    '말씀과 함께한 {n}번째 발걸음이에요! 오늘 하루도 평안하세요',
    '{n}번째 아멘, 참 귀합니다! 늘 강건하시길 축복합니다',
    '오늘 {n}번째로 큐티를 마치셨네요! 주님과 동행하는 하루 되세요'
  ];
  function pickAmenMessage(rank) {
    if (!rank) return '오늘의 큐티를 마치고 아멘 하셨습니다';   // ✓는 amenDoneHTML에서 붙임(중복 방지)
    var pool = rank === 1 ? AMEN_MSG_FIRST : AMEN_MSG_NEXT;
    var msg = pool[Math.floor(Math.random() * pool.length)];
    return msg.replace('{n}', rank);
  }
  function amenDoneHTML(rank) {
    return '<span class="qtc-amen-done">✓ ' + esc(pickAmenMessage(rank)) + '</span>';
  }
  function loadAmenState(me, t) {
    var box = document.getElementById('dashAmenBox'); if (!box) return;
    var uid = sbUser() && sbUser().id, tok = WPF.token();
    var url = window.SUPABASE_URL, ak = window.SUPABASE_ANON_KEY;
    if (!uid) { box.innerHTML = ''; return; }
    // 반드시 본인(user_id) 것만 조회 — 관리자는 RLS상 전체 qt_checks를 읽을 수 있어, 필터가 없으면
    // 다른 성도의 아멘이 잡혀 '내가 아멘한 것'처럼 잘못 표시된다.
    fetch(url + '/rest/v1/qt_checks?select=id&user_id=eq.' + uid + '&check_date=eq.' + t, { headers: { apikey: ak, Authorization: 'Bearer ' + tok } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        if (rows && rows.length) {
          box.innerHTML = amenDoneHTML(null);
          fetchAmenRank(t, ak, tok, url).then(function (rank) { if (rank) box.innerHTML = amenDoneHTML(rank); });
          return;
        }
        box.innerHTML = '<label><input type="checkbox" id="dashAmenChk"> 기도문까지 읽고, 오늘의 큐티에 아멘 합니다</label>';
        var chk = document.getElementById('dashAmenChk');
        if (chk) chk.onchange = function () {
          if (!chk.checked) return;
          chk.disabled = true;
          fetch(url + '/rest/v1/qt_checks', {
            method: 'POST', headers: { apikey: ak, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
            body: JSON.stringify({ user_id: uid, check_date: t })
          }).then(function (r) {
            if (!r.ok && r.status !== 409) return r.text().then(function (txt) { throw new Error(txt); });
            box.innerHTML = amenDoneHTML(null);
            fetchAmenRank(t, ak, tok, url).then(function (rank) { if (rank) box.innerHTML = amenDoneHTML(rank); });
          }).catch(function (e) {
            chk.disabled = false; chk.checked = false;
            var msg = (e && e.message) || '';
            if (/does not exist|42P01|schema cache|Could not find the table/i.test(msg)) {
              alert('저장에 실패했습니다 — Supabase에 qt_checks 테이블이 아직 없습니다.\n관리자는 supabase/qt_checks.sql 을 Supabase SQL Editor에서 1회 실행해 주세요.');
            } else {
              alert('저장에 실패했습니다: ' + (msg || '알 수 없는 오류') + '\n다시 시도해 주세요.');
            }
          });
        };
      })
      .catch(function () { box.innerHTML = ''; });
  }

  /* ================= 진행중인 교육 ================= */
  function fmtSize(n) { if (!n && n !== 0) return ''; if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(0) + ' KB'; return (n / 1048576).toFixed(1) + ' MB'; }
  function eduLabel(r) { return esc(r.title) + (r.cohort ? ' · ' + esc(r.cohort) : '') + (r.class_name ? ' · ' + esc(r.class_name) : ''); }
  /* ── 제자훈련 양육반(2026-11-11 담임목사 "메모를 남기면 회원 대시보드의 교육과정에 보이고, 출결·진도도"):
        내 반(rpc edu_my_classes)마다 진도·내 출결·모임 기록(날짜·나간 대목·인도자 메모) — rpc edu_class_state.
        강 이름은 js/disciple-data.js 를 필요할 때 불러 쓴다. 교적 본문은 읽지 않는다. ── */
  var DISC_DATA = 'js/disciple-data.js?v=20261111q';
  function eduRpc(name, args, tok, url, ak) {
    return fetch(url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: ak, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function discData() {
    if (window.WPC_DISCIPLE) return Promise.resolve(window.WPC_DISCIPLE);
    return new Promise(function (res) { var s = document.createElement('script'); s.src = DISC_DATA; s.onload = function () { res(window.WPC_DISCIPLE || null); }; s.onerror = function () { res(null); }; document.body.appendChild(s); });
  }
  function discCss() {
    if (document.getElementById('medCss')) return;
    var s = document.createElement('style'); s.id = 'medCss';
    s.textContent = '.med{border:1px solid #E6E4DF;border-radius:2px;padding:12px 14px;margin-bottom:10px;background:#fff}' +
      '.med-h{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}.med-h b{font-size:.95rem}' +
      '.med-role{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:#111;color:#fff;font-size:.72rem;vertical-align:1px}' +
      '.med-go{font-size:.82rem;color:var(--accent,#111);white-space:nowrap}.med-sub{margin:2px 0 8px;color:#8A8984;font-size:.8rem}' +
      '.med-prog{display:flex;justify-content:space-between;gap:8px;font-size:.84rem;margin:6px 0 4px}.med-prog b{font-variant-numeric:tabular-nums}' +
      '.med-bar{height:6px;border-radius:999px;background:#EFEDE8;overflow:hidden}.med-bar i{display:block;height:100%;background:#111}' +
      '.med-next{margin:6px 0 0;font-size:.82rem;color:#5F5E5A}' +
      '.med-att{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0;font-size:.82rem}.med-att span{padding:2px 9px;border-radius:999px;background:#F3F2EE}' +
      '.med-att .is-ok{background:#E6F2EC;color:#155e32}.med-att .is-late{background:#FFF3D6;color:#7a5600}.med-att .is-no{background:#FBE4E1;color:#9b2c20}' +
      '.med-log{list-style:none;margin:10px 0 0;padding:0}.med-log li{padding:8px 0;border-top:1px solid #F0EEEA;font-size:.84rem;line-height:1.6}' +
      '.med-log .d{font-weight:700;margin-right:6px}.med-log .p{color:#5F5E5A}.med-log .m{display:block;margin-top:3px;padding:6px 10px;background:#FAF9F6;border-left:3px solid #4F6B4A;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere}' +
      '.med-log .s{float:right;font-size:.76rem;color:#8A8984}.med details summary{cursor:pointer;font-size:.82rem;color:#5F5E5A;margin-top:6px;min-height:32px;display:flex;align-items:center}' +
      '.med-done{margin:8px 0 0;font-size:.84rem;color:#155e32;font-weight:700}';
    document.head.appendChild(s);
  }
  function discProg(D, done) {
    var set = {}; (done || []).forEach(function (k) { set[k] = 1; });
    var got = 0, total = 0, cur = null, next = null, curN = 0, curAll = 0;
    D.lessons.forEach(function (l) {
      var n = 0;
      l.parts.forEach(function (p, i) { total++; if (set[l.no + '-' + (i + 1)]) { n++; got++; } else if (!next) next = { lesson: l.no, part: i + 1, label: p }; });
      if (!cur && n < l.parts.length) { cur = l.no; curN = n; curAll = l.parts.length; }
    });
    var label = !got ? '시작 전' : got === total ? '13강 모두 마침' : curN ? cur + '강 진행 중 · ' + curAll + '대목 중 ' + curN : (cur - 1) + '강까지 마침';
    return { pct: total ? Math.round(got / total * 100) : 0, label: label, next: got && got < total ? next : null };
  }
  // ['7-1',…,'7-11','8-1',…,'8-4'] → '7강 1~11, 8강 1~4'
  function partsText(parts) {
    var by = {}; (parts || []).forEach(function (k) { var a = String(k).split('-'); (by[a[0]] = by[a[0]] || []).push(+a[1]); });
    return Object.keys(by).sort(function (a, b) { return a - b; }).map(function (l) {
      var ns = by[l].sort(function (a, b) { return a - b; }), out = [], s = ns[0], p = ns[0];
      for (var i = 1; i <= ns.length; i++) { if (ns[i] === p + 1) { p = ns[i]; continue; } out.push(s === p ? String(s) : s + '~' + p); s = p = ns[i]; }
      return l + '강 ' + out.join('·');
    }).join(', ');
  }
  function kmd(s) { var m = String(s || '').match(/^\d{4}-(\d\d)-(\d\d)/); return m ? (+m[1]) + '월 ' + (+m[2]) + '일' : ''; }
  function discHTML(c, st, D) {
    var lead = st.role === 'leader' || st.role === 'admin';
    var p = discProg(D, st.done), live = (st.meetings || []).filter(function (m) { return !m.voided; }).slice().sort(function (a, b) { return a.meet_date < b.meet_date ? 1 : -1; });
    var my = {}; (st.my_attend || []).forEach(function (a) { my[a.meet_date] = a.status; });
    var cnt = { '출석': 0, '지각': 0, '결석': 0 }; (st.my_attend || []).forEach(function (a) { if (cnt[a.status] != null) cnt[a.status]++; });
    var byM = {}; (st.attend || []).forEach(function (a) { if (a.status === '출석' || a.status === '지각') byM[a.meeting_id] = (byM[a.meeting_id] || 0) + 1; });
    var cls = function (s) { return s === '출석' ? 'is-ok' : s === '지각' ? 'is-late' : s === '결석' ? 'is-no' : ''; };
    var row = function (m) {
      var s = lead ? (byM[m.id] ? '출석 ' + byM[m.id] + '명' : '') : (my[m.meet_date] || '출결 기록 없음');
      return '<li><span class="s">' + esc(s) + '</span><span class="d">' + esc(kmd(m.meet_date)) + ' 모임</span>' +
        '<span class="p">' + ((m.parts || []).length ? '나간 대목 ' + esc(partsText(m.parts)) : '나간 대목 기록 없음') + '</span>' +
        (m.memo ? '<span class="m">' + esc(m.memo) + '</span>' : '') + '</li>';
    };
    return '<div class="med-h"><b>' + eduLabel(c) + (lead ? '<span class="med-role">' + (st.role === 'admin' ? '관리자' : '인도자') + '</span>' : '') + '</b>' +
      '<a class="med-go" href="classroom.html#disciple/c/' + encodeURIComponent(c.id) + '">강의실에서 보기 →</a></div>' +
      (c.meet_info ? '<p class="med-sub">' + esc(c.meet_info) + '</p>' : '') +
      '<div class="med-prog"><span>진도 · ' + esc(p.label) + '</span><b>' + p.pct + '%</b></div><div class="med-bar" role="progressbar" aria-label="우리 반 진도" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p.pct + '"><i style="width:' + p.pct + '%"></i></div>' +
      (p.next ? '<p class="med-next">다음 모임은 ' + p.next.lesson + '강 「' + esc(p.next.label) + '」부터</p>' : '') +
      (st.completion ? '<p class="med-done">✓ 수료 · 제 ' + esc(st.completion.cert_no) + ' 호</p>' : '') +
      (lead ? '' : '<div class="med-att" aria-label="내 출결"><span class="is-ok">출석 ' + cnt['출석'] + '</span><span class="is-late">지각 ' + cnt['지각'] + '</span><span class="is-no">결석 ' + cnt['결석'] + '</span><span>모임 ' + live.length + '회</span></div>') +
      (live.length ? '<ul class="med-log" aria-label="모임 기록">' + row(live[0]) + '</ul>' +
        (live.length > 1 ? '<details><summary>지난 모임 기록 ' + (live.length - 1) + '번 보기</summary><ul class="med-log">' + live.slice(1).map(row).join('') + '</ul></details>' : '')
        : '<p class="med-next">아직 모임 기록이 없습니다.</p>');
  }
  function fillDisc(item, c, tok, url, ak) {
    var body = item.querySelector('.med-body');
    Promise.all([eduRpc('edu_class_state', { p_edu: c.id }, tok, url, ak), discData()]).then(function (out) {
      var st = out[0], D = out[1];
      if (!st || !st.ok || !D) throw new Error('state');
      body.innerHTML = discHTML(c, st, D);
    }).catch(function () {
      body.innerHTML = '<div class="med-h"><b>' + eduLabel(c) + '</b><a class="med-go" href="classroom.html#disciple/c/' + encodeURIComponent(c.id) + '">강의실에서 보기 →</a></div><p class="med-next">반 기록을 불러오지 못했습니다.</p>';
    });
  }
  function loadMyEdu(me) {
    var el = document.getElementById('myEdu'); if (!el) return;
    var url = window.SUPABASE_URL, ak = window.SUPABASE_ANON_KEY, tok = (window.WPF && WPF.token && WPF.token());
    if (!url || !ak || !tok) return;
    var t = todayStr();
    Promise.all([
      fetch(url + '/rest/v1/edu_records?select=id,title,cohort,class_name,edu_date,end_date,teacher,course_code&edu_date=lte.' + t, { headers: { apikey: ak, Authorization: 'Bearer ' + tok } })
        .then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }),
      eduRpc('edu_my_classes', { p_course: 'disciple' }, tok, url, ak).catch(function () { return []; })
    ]).then(function (res) {
        var discs = Array.isArray(res[1]) ? res[1] : [], did = {};
        discs.forEach(function (c) { did[c.id] = 1; });
        // 양육반은 아래 '내 반' 칸으로 보여 주고, 나머지 교육은 예전처럼
        var ongoing = (res[0] || []).filter(function (r) { return (!r.end_date || r.end_date >= t) && r.course_code !== 'disciple' && !did[r.id]; });
        if (!ongoing.length && !discs.length) { el.innerHTML = ''; return; }
        if (discs.length) discCss();
        var box = '<div class="form-card" style="padding:16px 18px;"><h3 style="margin:0 0 10px;font-size:1rem;color:var(--accent,#111111);">진행중인 교육</h3>';
        el.innerHTML = box + discs.map(function (c) {
          return '<div class="med" data-disc="' + esc(c.id) + '"><div class="med-body"><p class="qt-loading" style="margin:0">' + eduLabel(c) + ' 불러오는 중…</p></div>' +
            '<details class="med-mat" data-id="' + esc(c.id) + '"><summary>교육 자료 보기</summary><div class="my-edu-body" style="margin-top:6px;font-size:.83rem"></div></details></div>';
        }).join('') + ongoing.map(function (r) {
          return '<div class="my-edu-item" data-id="' + esc(r.id) + '" style="border:1px solid #F7F6F3;border-radius:2px;padding:10px 12px;margin-bottom:8px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;cursor:pointer" class="my-edu-head">' +
            '<b style="font-size:.92rem">' + eduLabel(r) + '</b>' +
            '<span style="font-size:.78rem;color:#A7A6A3">' + esc(r.teacher || '') + ' ▾</span></div>' +
            '<div class="my-edu-body" hidden style="margin-top:8px;font-size:.83rem"></div></div>';
        }).join('') + '</div>';
        Array.prototype.forEach.call(el.querySelectorAll('.my-edu-item'), function (box2) {
          var head = box2.querySelector('.my-edu-head'), bodyEl = box2.querySelector('.my-edu-body');
          var loaded = false;
          head.onclick = function () {
            bodyEl.hidden = !bodyEl.hidden;
            if (!bodyEl.hidden && !loaded) { loaded = true; loadMyEduMaterials(box2.dataset.id, bodyEl, tok, url, ak); }
          };
        });
        discs.forEach(function (c) { var it = el.querySelector('.med[data-disc="' + c.id + '"]'); if (it) fillDisc(it, c, tok, url, ak); });
        Array.prototype.forEach.call(el.querySelectorAll('.med-mat'), function (d) {
          d.addEventListener('toggle', function () { if (d.open && !d.dataset.ok) { d.dataset.ok = '1'; loadMyEduMaterials(d.dataset.id, d.querySelector('.my-edu-body'), tok, url, ak); } });
        });
      })
      .catch(function () { el.innerHTML = ''; });
  }
  function loadMyEduMaterials(eduId, bodyEl, tok, url, ak) {
    bodyEl.innerHTML = '<p class="qt-loading">자료 불러오는 중…</p>';
    fetch(url + '/rest/v1/edu_materials?edu_id=eq.' + eduId + '&select=*&order=created_at.desc', { headers: { apikey: ak, Authorization: 'Bearer ' + tok } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        rows = rows || [];
        if (!rows.length) { bodyEl.innerHTML = '<p style="color:#A7A6A3">등록된 자료가 없습니다.</p>'; return; }
        bodyEl.innerHTML = rows.map(function (r) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-top:1px solid #FAF9F6">' +
            '<span>' + esc(r.title) + (r.size ? ' <span style="color:#A7A6A3;font-size:.76rem">· ' + fmtSize(r.size) + '</span>' : '') + '</span>' +
            '<a href="#" class="my-mat-dl" data-path="' + esc(r.path) + '" data-title="' + esc(r.title) + '" style="color:var(--accent,#111111)">다운로드</a></div>';
        }).join('');
        Array.prototype.forEach.call(bodyEl.querySelectorAll('.my-mat-dl'), function (a) {
          a.onclick = function (e) {
            e.preventDefault(); var old = a.textContent; a.textContent = '준비 중…';
            fetch(url + '/storage/v1/object/sign/edu_materials/' + a.dataset.path.split('/').map(encodeURIComponent).join('/'), {
              method: 'POST', headers: { apikey: ak, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 3600 })
            }).then(function (r) { return r.json(); }).then(function (d) {
              a.textContent = old;
              if (!d || !d.signedURL) { alert('다운로드 오류: ' + (d && d.message || '알 수 없는 오류')); return; }
              window.open(url + '/storage/v1' + d.signedURL + '&download=' + encodeURIComponent(a.dataset.title || ''), '_blank');
            }).catch(function (err) { a.textContent = old; alert('다운로드 오류: ' + err.message); });
          };
        });
      })
      .catch(function () { bodyEl.innerHTML = '<p style="color:#A7A6A3">자료를 불러오지 못했습니다.</p>'; });
  }

  /* ================= 헌금 ================= */
  function offeringsFromSupabase(me) {
    var url = window.SUPABASE_URL, ak = window.SUPABASE_ANON_KEY, tok = (window.WPF && WPF.token && WPF.token());
    var keys = [me.memberKey, me.spouseKey].filter(Boolean);
    if (!url || !ak || !tok || !keys.length) return Promise.reject(new Error('no-supabase'));
    var inlist = keys.map(function (k) { return '"' + encodeURIComponent(k) + '"'; }).join(',');
    var q = url + '/rest/v1/offerings?select=offer_date,category,service,giver,member_key,amount&member_key=in.(' + inlist + ')&order=offer_date.desc&limit=5000';
    return fetch(q, { headers: { apikey: ak, Authorization: 'Bearer ' + tok } })
      .then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error(t || ('HTTP ' + r.status)); }); return r.json(); });
  }
  function spouseBanner(name) {
    return name ? '<p style="background:#FCFBF8;border:1px solid #E1E0DD;color:#555555;padding:8px 12px;border-radius:2px;font-size:.85rem;margin-bottom:14px;">배우자 <b>' + esc(name) + '</b>님과 <b>가정 헌금</b>이 합산되어 표시됩니다.</p>' : '';
  }
  function loadOfferings(me) {
    var el = document.getElementById('offeringList');
    offeringsFromSupabase(me).then(function (rows) {
      var note = spouseBanner(me.spouse);
      var list = (rows || []).map(function (o) {
        return { date: o.offer_date, account: o.category || '', service: o.service || '', amount: o.amount, giver: o.giver || '',
                 who: (me.spouseKey && String(o.member_key) === String(me.spouseKey)) ? 'spouse' : 'self' };
      });
      if (!list.length) { el.innerHTML = note + '<p style="color:var(--ink-soft);font-size:.9rem;">조회된 헌금 내역이 없습니다.</p>'; return; }
      var r = { spouse: me.spouse || '', total: list.reduce(function (s, o) { return s + (Number(o.amount) || 0); }, 0) };
      renderWithFilter(el, list, r, me, note);
    }).catch(function () {
      WPF.call('myOfferings').then(function (r) {
        var note = spouseBanner(r.spouse);
        var list = r.offerings || [];
        if (!list.length) { el.innerHTML = note + '<p style="color:var(--ink-soft);font-size:.9rem;">조회된 헌금 내역이 없습니다.</p>'; return; }
        renderWithFilter(el, list, r, me, note);
      }).catch(function (e) {
        if (el) el.innerHTML = '<p style="color:var(--accent-soft);font-size:.9rem;">헌금 조회 실패: ' + esc(e.message) + '</p>';
      });
    });
  }
  function fmtDate(d) { return String(d == null ? '' : d).slice(0, 10); }
  function anyService(list) { return list.some(function (o) { return o.service; }); }
  function statCard(label, val, color) {
    return '<div style="flex:1;min-width:104px;background:#fff;border:1px solid #F7F6F3;border-radius:2px;padding:13px 15px;"><div style="color:#898885;font-size:.76rem;margin-bottom:5px;">' + label + '</div><div style="font-size:1.2rem;font-weight:700;color:' + color + ';">' + val + '</div></div>';
  }
  function whoOf(o, selfName, spouseName) {
    if (o.giver) {
      if (spouseName && o.giver === spouseName) return 'spouse';
      if (selfName && o.giver === selfName) return 'self';
    }
    if (o.who === 'self' || o.who === 'spouse') return o.who;
    return 'self';
  }
  function renderWithFilter(el, list, r, me, spouseNote) {
    var selfName = me.memberName || '본인';
    var spouseName = r.spouse || '';
    var hasSelf = list.some(function (o) { return whoOf(o, selfName, spouseName) === 'self'; });
    var hasSpouse = !!spouseName && list.some(function (o) { return whoOf(o, selfName, spouseName) === 'spouse'; });
    if (!hasSpouse || !hasSelf) { renderOfferingView(el, list, r, me, spouseNote); return; }
    el.innerHTML =
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
      '  <button type="button" class="btn fm-who" data-w="all">합산</button>' +
      '  <button type="button" class="btn fm-who" data-w="self">' + esc(selfName) + '</button>' +
      '  <button type="button" class="btn fm-who" data-w="spouse">' + esc(spouseName) + '</button>' +
      '</div><div id="fmInner"></div>';
    var inner = el.querySelector('#fmInner');
    var tabs = el.querySelectorAll('.fm-who');
    function setActive(b) {
      Array.prototype.forEach.call(tabs, function (x) { x.style.background = '#fff'; x.style.color = 'var(--accent,#111111)'; x.style.border = '1px solid #D9D8D5'; });
      b.style.background = 'var(--accent,#111111)'; b.style.color = '#fff'; b.style.border = '1px solid var(--accent,#111111)';
    }
    function show(w, btn) {
      setActive(btn);
      var filtered = w === 'all' ? list : list.filter(function (o) { return whoOf(o, selfName, spouseName) === w; });
      var note = w === 'all' ? spouseNote : '';
      var rr = { spouse: r.spouse, total: w === 'all' ? r.total : undefined };
      renderOfferingView(inner, filtered, rr, me, note);
    }
    Array.prototype.forEach.call(tabs, function (b) { b.onclick = function () { show(b.dataset.w, b); }; });
    show('all', tabs[0]);
  }
  function renderOfferingView(el, list, r, me, spouseNote) {
    // 테마 색(남색·연남색·금색 계열) — 큰 항목 다섯은 제 색, 나머지는 회색 '기타'로 묶어 원그래프에 보인다(2026-09-29)
    var PAL = ['#111111', '#555555', '#111111', '#ABAAA7', '#B9B8B5'], ETC = '#C4C3C0';
    var byAcc = {};
    list.forEach(function (o) { var a = o.account || '기타'; if (!byAcc[a]) byAcc[a] = { name: a, total: 0, count: 0 }; byAcc[a].total += Number(o.amount) || 0; byAcc[a].count++; });
    var accs = Object.keys(byAcc).map(function (k) { return byAcc[k]; }).sort(function (a, b) { return b.total - a.total; });
    accs.forEach(function (a, i) { a.color = i < PAL.length ? PAL[i] : ETC; });
    // 원그래프·범례용: 다섯 항목 + 기타
    var pie = accs.slice(0, PAL.length), rest = accs.slice(PAL.length);
    if (rest.length === 1) pie.push(rest[0]);
    else if (rest.length > 1) pie.push({ name: '기타 ' + rest.length + '개', total: rest.reduce(function (x, a) { return x + a.total; }, 0), color: ETC, etc: rest.map(function (a) { return a.name; }).join(', ') });
    var total = r.total || list.reduce(function (s, o) { return s + (Number(o.amount) || 0); }, 0);
    var ds = list.map(function (o) { return fmtDate(o.date); }).filter(Boolean).sort();
    var period = ds.length ? ds[0] + ' ~ ' + ds[ds.length - 1] : '';
    var hasGiver = list.some(function (o) { return o.giver && o.giver !== (me.memberName || ''); });
    var R = 54, C = 2 * Math.PI * R, off = 0;
    var segs = pie.map(function (a) {
      var len = (a.total / (total || 1)) * C;
      var s = '<circle r="' + R + '" cx="75" cy="75" fill="none" stroke="' + a.color + '" stroke-width="22" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 75 75)"></circle>';
      off += len; return s;
    }).join('');
    var donut = '<svg viewBox="0 0 150 150" width="150" height="150" style="flex:0 0 auto;">' + segs +
      '<text x="75" y="70" text-anchor="middle" font-size="10" fill="#898885">총 헌금</text>' +
      '<text x="75" y="89" text-anchor="middle" font-size="12" font-weight="700" fill="#111111">' + won(total) + '</text></svg>';
    var legend = '<div style="flex:1;min-width:180px;display:flex;flex-direction:column;gap:6px;">' +
      pie.map(function (a) { return '<div' + (a.etc ? ' title="' + esc(a.etc) + '"' : '') + ' style="display:flex;align-items:center;gap:8px;font-size:.85rem;"><span style="width:11px;height:11px;border-radius:3px;background:' + a.color + ';flex:0 0 auto;"></span><span style="flex:1;">' + esc(a.name) + '</span><b style="font-variant-numeric:tabular-nums;">' + won(a.total) + '</b><span style="color:#A7A6A3;width:40px;text-align:right;">' + (total ? (a.total / total * 100).toFixed(0) : 0) + '%</span></div>'; }).join('') +
      '</div>';
    var maxAcc = accs.length ? accs[0].total : 1;
    var byTab = '<table style="width:100%;border-collapse:collapse;font-size:.88rem;">' +
      accs.map(function (a) {
        var bar = (a.total / (maxAcc || 1) * 100).toFixed(1);
        return '<tr><td style="padding:7px 8px 7px 0;white-space:nowrap;"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:' + a.color + ';margin-right:6px;"></span>' + esc(a.name) + '</td>' +
          '<td style="width:44%;padding:7px 0;"><div style="background:#F6F5F2;border-radius:5px;height:9px;overflow:hidden;"><div style="width:' + bar + '%;height:100%;background:' + a.color + ';"></div></div></td>' +
          '<td style="text-align:right;padding:7px 0 7px 8px;font-variant-numeric:tabular-nums;"><b>' + won(a.total) + '</b> <span style="color:#A7A6A3;">' + a.count + '건</span></td></tr>';
      }).join('') + '</table>';
    var sorted = list.slice().sort(function (a, b) { return String(fmtDate(b.date)).localeCompare(String(fmtDate(a.date))); });
    var sv = anyService(list);
    var allTab = '<div style="overflow:auto;max-height:460px;"><table class="board-table" style="width:100%;border-collapse:collapse;font-size:.88rem;">' +
      '<thead><tr style="position:sticky;top:0;background:#FDFCF9;"><th style="text-align:left;padding:8px;">일자</th>' + (hasGiver ? '<th style="text-align:left;padding:8px;">헌금자</th>' : '') + '<th style="text-align:left;padding:8px;">항목</th>' + (sv ? '<th style="text-align:left;padding:8px;">예배</th>' : '') + '<th style="text-align:right;padding:8px;">금액</th></tr></thead><tbody>' +
      sorted.map(function (o) { return '<tr><td style="padding:6px 8px;">' + esc(fmtDate(o.date)) + '</td>' + (hasGiver ? '<td style="padding:6px 8px;">' + esc(o.giver || '') + '</td>' : '') + '<td style="padding:6px 8px;">' + esc(o.account || '') + '</td>' + (sv ? '<td style="padding:6px 8px;">' + esc(o.service || '') + '</td>' : '') + '<td style="padding:6px 8px;text-align:right;font-variant-numeric:tabular-nums;">' + won(o.amount) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr style="font-weight:700;background:#FDFCF9;"><td colspan="' + (1 + (hasGiver ? 1 : 0) + (sv ? 1 : 0)) + '" style="padding:8px;text-align:right;">합계</td><td style="padding:8px;text-align:right;">' + won(total) + '</td></tr></tfoot></table></div>';
    el.innerHTML = spouseNote +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">' +
        statCard('총 헌금액', won(total) + '원', '#111111') +
        statCard('헌금 건수', list.length + '건', '#555555') +
        statCard('헌금 항목', accs.length + '개', '#777673') +
      '</div>' +
      '<div class="form-card" style="display:flex;gap:18px;flex-wrap:wrap;align-items:center;justify-content:center;margin-bottom:14px;padding:18px;">' + donut + legend + '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
        '<button type="button" class="btn os-tab" data-o="acc">항목별</button>' +
        '<button type="button" class="btn os-tab" data-o="all">전체 내역</button>' +
      '</div>' +
      '<div id="osPanel"></div>' +
      '<p style="color:var(--ink-soft);font-size:.8rem;margin-top:10px;">본인(부부)에게만 표시됩니다.' + (period ? ' · 기간 ' + esc(period) : '') + '</p>';
    var panel = el.querySelector('#osPanel');
    var tabs2 = el.querySelectorAll('.os-tab');
    function setActive2(b) {
      Array.prototype.forEach.call(tabs2, function (x) { x.style.background = '#fff'; x.style.color = 'var(--accent,#111111)'; x.style.border = '1px solid #D9D8D5'; });
      b.style.background = 'var(--accent,#111111)'; b.style.color = '#fff'; b.style.border = '1px solid var(--accent,#111111)';
    }
    function show2(which, btn) { setActive2(btn); panel.innerHTML = which === 'all' ? allTab : '<div class="form-card" style="padding:16px;">' + byTab + '</div>'; }
    Array.prototype.forEach.call(tabs2, function (b) { b.onclick = function () { show2(b.dataset.o, b); }; });
    show2('acc', tabs2[0]);
  }

  /* ================= 가계도 ================= */
  // 가족 명단(my_family)은 가계도와 주일학교 안내가 같이 쓰므로 한 번만 불러 재사용한다.
  var FAM_CACHE = null;
  function famMembers() {
    if (FAM_CACHE) return FAM_CACHE;
    if (!(window.WPF && WPF.call)) return Promise.reject(new Error('no-wpf'));
    FAM_CACHE = WPF.call('myFamily').then(function (r) { return (r && r.members) || []; });
    return FAM_CACHE;
  }
  // 생년월일: 매칭키(이름|YYYYMMDD)에서 정확히 추출, 없으면 birth 앞 10자. 없으면 ''.
  function famBirth(m) { var bd = (String(m.member_key || '').split('|')[1]) || ''; if (bd.length === 8) return bd.slice(0, 4) + '-' + bd.slice(4, 6) + '-' + bd.slice(6, 8); return String(m.birth || '').slice(0, 10); }
  // 만 나이. 생년월일이 없으면 null(= 나이를 모름).
  function famAge(m) {
    var b = famBirth(m); if (!/^\d{4}-\d{2}-\d{2}$/.test(b)) return null;
    var d = new Date(b + 'T00:00:00'); if (isNaN(d)) return null;
    var n = new Date(), a = n.getFullYear() - d.getFullYear();
    if ((n.getMonth() - d.getMonth() || n.getDate() - d.getDate()) < 0) a--;
    return a;
  }
  function famHeadOf(m) { return m.head || m.name; }
  function loadFamily(me) {
    var el = document.getElementById('familyTree'); if (!el) return;
    if (!(window.WPF && WPF.call)) return;
    /* 새 가계도(20261226_2200_kinship.sql). SQL 을 실행하기 전이면 옛 화면을 그린다 */
    brFetch('rpc/my_kin_tree', { method: 'POST', body: '{}' }).then(function (d) {
      if (!d) { el.innerHTML = ''; return; }                                    /* 준회원 */
      if ((d.people || []).length < 2) { el.innerHTML = famCard('<p style="margin:0;font-size:.92rem;color:var(--ink-soft)">아직 이어진 가족이 없습니다.</p>'); return; }
      return kinLoad().then(function () {
        el.innerHTML = famCard('<div class="fam-kin"></div>');
        var f = WPKin.fromServer(d); WPKinTree.mount(el.querySelector('.fam-kin'), f, { me: f.me, save: ['png'] });
      });
    }).catch(function (e) {
      if (/PGRST202|42883|HTTP 404/.test(e.message || '')) return famOld(el, me);
      el.innerHTML = famCard('<p style="margin:0;font-size:.92rem;color:var(--ink-soft)">가계도를 불러오지 못했습니다. 새로고침해 주세요.</p>');
    });
  }
  function famCard(body) { return '<div class="form-card" style="padding:16px 18px;"><h3 style="margin:0 0 10px;color:var(--accent,#111111);font-size:1rem">우리 가족 가계도</h3>' + body + '</div>'; }
  function kinLoad() {
    return ['kinship-terms', 'kinship', 'kinship-tree'].reduce(function (p, n, i) {
      return p.then(function () {
        if ([window.WPKinTerms, window.WPKin, window.WPKinTree][i]) return;
        return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'js/' + n + '.js?v=20261226kin3'; s.onload = ok; s.onerror = function () { s.remove(); no(new Error(n)); }; document.body.appendChild(s); });
      });
    }, Promise.resolve());
  }
  function famOld(el, me) {
    return famMembers().then(function (ms) {
      if (!ms.length) { el.innerHTML = ''; return; }
      el.innerHTML = renderFamilyTree(ms, me);
    }).catch(function () { el.innerHTML = ''; });
  }
  function renderFamilyTree(ms, me) {
    var myKeys = [me.memberKey, me.spouseKey].filter(Boolean).map(String);
    var bday = famBirth;
    function headOf(m) { return famHeadOf(m); }
    var heads = {}, order = [];
    ms.forEach(function (m) { var h = headOf(m); if (!heads[h]) { heads[h] = []; order.push(h); } heads[h].push(m); });
    var myHead = (function () { for (var i = 0; i < ms.length; i++) if (myKeys.indexOf(String(ms[i].member_key)) >= 0) return headOf(ms[i]); return order[0]; })();
    order.sort(function (a, b) { return (b === myHead ? 0 : 1) - (a === myHead ? 0 : 1) || a.localeCompare(b, 'ko'); });
    function isMine(m) { return myKeys.indexOf(String(m.member_key)) >= 0; }
    function person(m, kind) {
      var mine = isMine(m);
      var icon = kind === 'head' ? '⌂ ' : (kind === 'spouse' ? '' : '');
      return '<span style="display:inline-flex;align-items:center;gap:5px">' + icon +
        '<b style="' + (mine ? 'color:#555555' : (kind === 'head' ? 'color:var(--accent,#111111)' : '')) + '">' + esc(m.name) + '</b>' +
        (mine ? '<span style="font-size:.7rem;background:#FCFBF8;color:#555555;border-radius:999px;padding:1px 7px">나</span>' : '') +
        '<span style="font-size:.74rem;color:#898885">' + esc(kind === 'head' ? '세대주' : (m.relation || (kind === 'spouse' ? '배우자' : ''))) + (bday(m) ? ' · ' + esc(bday(m)) : '') + '</span></span>';
    }
    function household(h) {
      var fam = heads[h];
      var head = null, spouse = null;
      for (var i = 0; i < fam.length; i++) if (fam[i].name === h) { head = fam[i]; break; }
      for (var j = 0; j < fam.length; j++) { var f = fam[j]; if (f !== head && (f.relation === '배우자' || (head && f.member_key && f.member_key === head.spouse_key))) { spouse = f; break; } }
      var others = fam.filter(function (m) { return m !== head && m !== spouse; }).sort(function (a, b) { return bday(a).localeCompare(bday(b)); });
      var origin = head && head.origin_head ? head.origin_head : '';
      var isMy = (h === myHead);
      return '<div style="border:1px solid ' + (isMy ? '#E1E0DD' : '#F7F6F3') + ';border-radius:2px;padding:12px 14px;margin-bottom:10px;background:' + (isMy ? '#f4fbf6' : '#fff') + '">' +
        (origin ? '<div style="font-size:.76rem;color:#A7A6A3;margin-bottom:5px">↑ ' + esc(origin) + '님 가정에서 분가</div>' : '') +
        '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">' + (head ? person(head, 'head') : '') + (spouse ? '<span style="color:#D8D7D4">—</span>' + person(spouse, 'spouse') : '') + '</div>' +
        others.map(function (m) { return '<div style="padding:4px 0 4px 18px;color:#D7D6D3">└ ' + person(m, 'child') + '</div>'; }).join('') +
        '</div>';
    }
    return '<div class="form-card" style="padding:16px 18px;"><h3 style="margin:0 0 4px;color:var(--accent,#111111);font-size:1rem">우리 가족 가계도</h3>' +
      '<p style="color:var(--ink-soft);font-size:.82rem;margin:0 0 12px">교적에 등록된 우리 가족 관계입니다. (변경은 교회 사무실·관리자에게 문의)</p>' +
      order.map(household).join('') + '</div>';
  }

  /* ================= QT 진행표 (성경 66권 커버리지) ================= */
  var BIBLE_OT = ['창세기', '출애굽기', '레위기', '민수기', '신명기', '여호수아', '사사기', '룻기', '사무엘상', '사무엘하', '열왕기상', '열왕기하', '역대상', '역대하', '에스라', '느헤미야', '에스더', '욥기', '시편', '잠언', '전도서', '아가', '이사야', '예레미야', '예레미야애가', '에스겔', '다니엘', '호세아', '요엘', '아모스', '오바댜', '요나', '미가', '나훔', '하박국', '스바냐', '학개', '스가랴', '말라기'];
  var BIBLE_NT = ['마태복음', '마가복음', '누가복음', '요한복음', '사도행전', '로마서', '고린도전서', '고린도후서', '갈라디아서', '에베소서', '빌립보서', '골로새서', '데살로니가전서', '데살로니가후서', '디모데전서', '디모데후서', '디도서', '빌레몬서', '히브리서', '야고보서', '베드로전서', '베드로후서', '요한일서', '요한이서', '요한삼서', '유다서', '요한계시록'];
  var BOOK_ALIAS = (function () {
    var m = {};
    BIBLE_OT.concat(BIBLE_NT).forEach(function (n) { m[n] = n; });
    var ab = { 창: '창세기', 출: '출애굽기', 레: '레위기', 민: '민수기', 신: '신명기', 수: '여호수아', 삿: '사사기', 룻: '룻기', 삼상: '사무엘상', 삼하: '사무엘하', 왕상: '열왕기상', 왕하: '열왕기하', 대상: '역대상', 대하: '역대하', 스: '에스라', 느: '느헤미야', 에: '에스더', 욥: '욥기', 시: '시편', 잠: '잠언', 전: '전도서', 아: '아가', 사: '이사야', 렘: '예레미야', 애: '예레미야애가', 겔: '에스겔', 단: '다니엘', 호: '호세아', 욜: '요엘', 암: '아모스', 옵: '오바댜', 욘: '요나', 미: '미가', 나: '나훔', 합: '하박국', 습: '스바냐', 학: '학개', 슥: '스가랴', 말: '말라기', 마: '마태복음', 막: '마가복음', 눅: '누가복음', 요: '요한복음', 행: '사도행전', 롬: '로마서', 고전: '고린도전서', 고후: '고린도후서', 갈: '갈라디아서', 엡: '에베소서', 빌: '빌립보서', 골: '골로새서', 살전: '데살로니가전서', 살후: '데살로니가후서', 딤전: '디모데전서', 딤후: '디모데후서', 딛: '디도서', 몬: '빌레몬서', 히: '히브리서', 약: '야고보서', 벧전: '베드로전서', 벧후: '베드로후서', 요일: '요한일서', 요이: '요한이서', 요삼: '요한삼서', 유: '유다서', 계: '요한계시록' };
    Object.keys(ab).forEach(function (k) { m[k] = ab[k]; });
    return m;
  })();
  function bookOf(scripture) {
    var s = String(scripture == null ? '' : scripture).trim();
    var m = s.match(/^([가-힣]+)/);
    if (!m) return null;
    var tok = m[1];
    if (BOOK_ALIAS[tok]) return BOOK_ALIAS[tok];
    for (var len = tok.length; len >= 1; len--) {
      var pre = tok.slice(0, len);
      if (BOOK_ALIAS[pre]) return BOOK_ALIAS[pre];
    }
    return null;
  }
  function loadQtProgress(me) {
    var el = document.getElementById('qtProgress'); if (!el) return;
    el.innerHTML = '<div class="form-card" style="padding:16px 18px;"><h3 style="margin:0 0 4px;font-size:1rem;color:var(--accent,#111111);">QT 진행표</h3><p style="color:var(--ink-soft);font-size:.82rem;margin:0 0 12px;">아멘한 큐티의 말씀 본문이 성경 66권 중 어디를 지나왔는지 보여줍니다. 표시된 책을 누르면 그때 읽은 큐티를 다시 볼 수 있습니다.</p><div id="qtProgGrid"><p class="qt-loading">불러오는 중…</p></div><div id="qtProgDetail"></div></div>';
    var url = window.SUPABASE_URL, ak = window.SUPABASE_ANON_KEY, tok = (window.WPF && WPF.token && WPF.token());
    var uid = sbUser() && sbUser().id;
    if (!uid || !tok) { el.querySelector('#qtProgGrid').innerHTML = ''; return; }
    fetch(url + '/rest/v1/qt_checks?select=check_date&order=check_date.asc', { headers: { apikey: ak, Authorization: 'Bearer ' + tok } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (checks) {
        var dates = (checks || []).map(function (c) { return c.check_date; }).filter(Boolean);
        if (!dates.length) { drawGrid({}, {}); return; }
        var inlist = dates.map(function (d) { return '"' + d + '"'; }).join(',');
        return fetch(url + '/rest/v1/qt_published?select=sermon_date,title,scripture,qt_bible_text,content,prayer&sermon_date=in.(' + inlist + ')&order=sermon_date.desc', { headers: { apikey: ak, Authorization: 'Bearer ' + ak } })
          .then(function (r) { return r.ok ? r.json() : []; })
          .then(function (rows) {
            // 같은 날짜에 중복 게시된 큐티가 있으면 하루=1건으로 합침(내용이 더 채워진 레코드 우선)
            var seen = {}, uniq = [];
            function score(r) { return (r.content ? 1 : 0) + (r.qt_bible_text ? 1 : 0) + (r.prayer ? 1 : 0); }
            (rows || []).forEach(function (r) {
              var k = r.sermon_date;
              if (!(k in seen)) { seen[k] = uniq.length; uniq.push(r); }
              else if (score(r) > score(uniq[seen[k]])) uniq[seen[k]] = r;
            });
            var covered = {}, byBook = {};
            uniq.forEach(function (r) {
              var bk = bookOf(r.scripture); if (!bk) return;
              covered[bk] = (covered[bk] || 0) + 1;
              (byBook[bk] = byBook[bk] || []).push(r);
            });
            drawGrid(covered, byBook);
          });
      })
      .catch(function () { drawGrid({}, {}); });
    function grpHTML(list, covered) {
      return '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:6px;">' +
        list.map(function (b) {
          var n = covered[b] || 0;
          var on = n > 0;
          return '<div class="qtc-bookcell' + (on ? ' on' : '') + '" data-book="' + esc(b) + '" title="' + esc(b) + (on ? ' · ' + n + '회 · 눌러서 보기' : '') + '" style="padding:7px 4px;text-align:center;border-radius:2px;font-size:.74rem;font-weight:700;background:' + (on ? '#0d9488' : '#FAF9F6') + ';color:' + (on ? '#fff' : '#A7A6A3') + ';word-break:keep-all;line-height:1.3;' + (on ? 'cursor:pointer;' : '') + '">' + esc(b) + (on ? '<div style="font-size:.64rem;font-weight:400;opacity:.85;">' + n + '회</div>' : '') + '</div>';
        }).join('') + '</div>';
    }
    function entryHTML(r, i) {
      return '<div class="qtc-bookentry" data-i="' + i + '" style="border:1px solid #F7F6F3;border-radius:2px;padding:10px 12px;margin-bottom:8px;cursor:pointer;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<b style="font-size:.9rem;">' + esc(r.title || '') + '</b>' +
        '<span style="font-size:.76rem;color:#A7A6A3;">' + esc(r.sermon_date) + ' ▾</span></div>' +
        (r.scripture ? '<div style="font-size:.8rem;color:var(--accent,#111111);margin-top:2px;">' + esc(r.scripture) + '</div>' : '') +
        '<div class="qtc-bookentry-body" hidden style="margin-top:10px;"></div></div>';
    }
    function drawGrid(covered, byBook) {
      var grid = el.querySelector('#qtProgGrid'); if (!grid) return;
      var detail = el.querySelector('#qtProgDetail');
      var totalCovered = BIBLE_OT.concat(BIBLE_NT).filter(function (b) { return covered[b]; }).length;
      grid.innerHTML =
        '<p style="font-size:.85rem;color:#4F4E4B;margin:0 0 10px;font-weight:600;">' + totalCovered + ' / 66권 커버</p>' +
        '<div style="margin-bottom:6px;font-size:.76rem;color:#A7A6A3;font-weight:700;">구약</div>' + grpHTML(BIBLE_OT, covered) +
        '<div style="margin:14px 0 6px;font-size:.76rem;color:#A7A6A3;font-weight:700;">신약</div>' + grpHTML(BIBLE_NT, covered);
      Array.prototype.forEach.call(grid.querySelectorAll('.qtc-bookcell.on'), function (cell) {
        cell.onclick = function () { showBookQt(cell.dataset.book, byBook[cell.dataset.book] || [], detail); };
      });
    }
    function showBookQt(book, rows, detail) {
      if (!detail) return;
      detail.innerHTML = '<div style="border-top:1px solid #F9F8F5;margin-top:16px;padding-top:14px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
        '<b style="font-size:.92rem;color:var(--accent,#111111);">' + esc(book) + ' — 읽은 큐티 ' + rows.length + '건</b>' +
        '<button type="button" id="qtProgDetailClose" class="btn btn-line" style="padding:3px 12px;font-size:.78rem;white-space:nowrap;">✕ 닫기</button></div>' +
        '<div style="margin-top:10px;">' + rows.map(entryHTML).join('') + '</div></div>';
      var closeBtn = detail.querySelector('#qtProgDetailClose');
      if (closeBtn) closeBtn.onclick = function () { detail.innerHTML = ''; };
      Array.prototype.forEach.call(detail.querySelectorAll('.qtc-bookentry'), function (card) {
        var r = rows[Number(card.dataset.i)];
        var body = card.querySelector('.qtc-bookentry-body');
        var loaded = false;
        card.onclick = function () {
          body.hidden = !body.hidden;
          if (!body.hidden && !loaded) {
            loaded = true;
            body.innerHTML =
              (r.qt_bible_text ? '<div class="qtc-bible">' + bibleVersesHTML(r.qt_bible_text) + '</div>' : '') +
              (r.content ? '<div class="qtc-head">묵상</div><div class="qtc-body">' + toParaHTML(r.content) + '</div>' : '') +
              (r.prayer ? '<div class="qtc-head">기도</div><div class="qtc-body">' + toParaHTML(r.prayer) + '</div>' : '');
          }
        };
      });
      detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  /* ================= 주일학교 — 교사 현황·달란트 / 어린이 내 달란트 =================
   * 권한은 supabase/sunday_school.sql 의 RLS·RPC가 결정:
   *  · 교사/부장/서기(+관리자) → 현황판·어린이 달란트 관리, 부장/서기만 현황판 편집
   *  · 어린이 → 자기 달란트 조회만
   * SQL 미실행 등으로 RPC가 없으면 섹션 자체를 조용히 숨긴다. */
  // 학생으로 취급하는 주일학교 직분 — supabase ss_student_roles() 와 값·순서를 맞춘다.
  var SS_LEVELS = ['어린이', '중학생', '고등학생'];
  // isStudent 는 20260817_2345_ss_school_levels.sql 이후에 내려온다. 아직 안 돌렸으면 role 로 판단.
  function isSsStudent(ctx) { return !!(ctx && (ctx.isStudent || SS_LEVELS.indexOf(ctx.role) >= 0)); }
  var SS_DEPT_LEVEL = { '유초등부': '어린이', '중등부': '중학생', '고등부': '고등학생' };   // 담당 부서(교적 ss_dept) → 학년
  function ssLevelOrder(r) { var i = SS_LEVELS.indexOf(r || '어린이'); return i < 0 ? 99 : i; }

  function loadSundaySchool(me) {
    var el = document.getElementById('ssDash'); if (!el) return;
    ssContext().then(function (ctx) {
      if (ctx.isTeacher) {
        var tb = document.getElementById('teacherDash');
        tb.innerHTML = '<div id="teacherBody" style="margin-bottom:22px;"></div><div id="attAdminBox" style="margin-bottom:22px;"></div>';
        renderSsTeacher(tb.querySelector('#teacherBody'), ctx, me);
        /* 출석 통계(관리자) — 나의 출석에서 교사 생활 탭으로 옮김(2026-09-29). 관리자는 서버에서 교사단으로 치므로 늘 이 탭이 있다 */
        loadAttendanceAdmin(tb.querySelector('#attAdminBox'));
        dashTabAdd('teach', '교사 생활');
      }
      else if (isSsStudent(ctx)) {
        el.style.marginBottom = '22px';
        /* 학생 본인 — 인증·출석·달란트 그래프 한 카드(자녀 화면과 같은 모양). 헌금은 위 '헌금' 카드에 */
        el.innerHTML = '<div class="form-card" style="padding:16px 18px;"><h3 style="margin:0 0 4px;font-size:1rem;color:var(--accent,#111111);">나의 주일학교</h3>' +
          '<p style="color:var(--ink-soft);font-size:.82rem;margin:0 0 6px;">QT·필사·미션 인증을 올리고, 올해 출석과 달란트를 봅니다.</p><div id="ssSelf"></div></div>';
        renderKidBlock(el.querySelector('#ssSelf'), { member_key: me.memberKey, name: me.memberName || '나' }, { self: true });
      }
      else { el.style.marginBottom = '22px'; loadMyTalents(el, ctx, me); }   /* 어른(교사 아님): 달란트를 받은 적이 있을 때만 '나의 달란트' */
    });
  }

  /* ── 보호자 안내: 교적에 자녀가 있는데 ss_my_children() 이 0명일 때 ──
   * 자녀가 '우리 아이 주일학교'에 뜨려면 교적(gyojeok)이 세 가지를 모두 갖춰야 한다.
   *   ① 세대주가 나와 같을 것            ② 주일학교 = 어린이·중학생·고등학생
   *   ③ 매칭키(이름|생년월일)가 비어 있지 않을 것
   * ①은 가계도에 자녀가 보이는 것으로 이미 확인되므로, 남은 ②·③을 짚어 준다.
   * (my_family 는 주일학교 칸을 돌려주지 않으므로 ②는 단정하지 않고 함께 안내) */
  var SS_CHILD_REL = /^(장남|차남|삼남|사남|아들|장녀|차녀|삼녀|사녀|딸|자녀|손자|손녀)$/;
  function ssGuardianHint(el, me) {
    if (!el) return;
    famMembers().then(function (ms) {
      var myKeys = [me.memberKey, me.spouseKey].filter(Boolean).map(String);
      var myHead = '';
      for (var i = 0; i < ms.length; i++) if (myKeys.indexOf(String(ms[i].member_key)) >= 0) { myHead = famHeadOf(ms[i]); break; }
      if (!myHead) { el.innerHTML = ''; return; }
      // 같은 세대의 자녀 중 미성년(또는 생년월일 미등록으로 나이를 모르는) 경우만 안내한다.
      var kids = ms.filter(function (m) {
        if (famHeadOf(m) !== myHead) return false;
        if (myKeys.indexOf(String(m.member_key)) >= 0) return false;
        if (!SS_CHILD_REL.test(String(m.relation || '').trim())) return false;
        var a = famAge(m);
        return a === null || a < 20;
      });
      if (!kids.length) { el.innerHTML = ''; return; }
      var noKey = kids.filter(function (m) { return !String(m.member_key || '').trim(); });
      var names = kids.map(function (m) { return esc(m.name); }).join('·');
      el.innerHTML =
        '<div class="form-card" style="padding:16px 18px;">' +
        '<h3 style="margin:0 0 6px;font-size:1rem;color:var(--accent,#111111);">자녀들의 교회생활</h3>' +
        '<p style="color:var(--ink-soft);font-size:.84rem;margin:0 0 8px;line-height:1.75;">' +
        '<b>' + names + '</b> 자녀가 아직 <b>주일학교와 연결되지 않았습니다</b>. 연결되면 이곳에서 자녀의 달란트·QT/필사·미션 인증·헌금을 보고, 인증샷을 대신 올릴 수 있어요.</p>' +
        '<p style="font-size:.82rem;color:#898885;margin:0 0 10px;line-height:1.75;">교적에 자녀의 <b>' +
        (noKey.length ? '생년월일' : '주일학교 학년(어린이·중학생·고등학생)') + '</b>이 없어서 그렇습니다. <b>내 정보</b>에서 직접 입력하실 수 있어요.</p>' +
        '<a class="btn btn-line" href="admin.html" style="padding:7px 15px;font-size:.85rem;">내 정보에서 자녀 교적 정보 입력 →</a>' +
        '<p style="font-size:.76rem;color:#A7A6A3;margin:10px 0 0;">※ 세대주와 그 배우자만 수정할 수 있습니다. 이름·가족관계 변경은 교회 사무실에 문의해 주세요.</p>' +
        '</div>';
    }).catch(function () { el.innerHTML = ''; });
  }

  /* ── 어린이(달란트 받은 계정): 나의 달란트 ── */
  function loadMyTalents(el, ctx, me) {
    if (!me.memberKey) { el.innerHTML = ''; return; }
    brFetch('ss_talents?select=id,amount,reason,talent_date,created_by&member_key=eq.' + encodeURIComponent(me.memberKey) + '&order=talent_date.desc,id.desc&limit=500')
      .then(function (rows) {
        rows = rows || [];
        if (!rows.length && !isSsStudent(ctx)) { el.innerHTML = ''; return; }
        var total = rows.reduce(function (s, r) { return s + (Number(r.amount) || 0); }, 0);
        el.innerHTML =
          '<div class="form-card" style="padding:16px 18px;">' +
          '<h3 style="margin:0 0 4px;font-size:1rem;color:var(--accent,#111111);">나의 달란트</h3>' +
          '<p style="color:var(--ink-soft);font-size:.82rem;margin:0 0 12px;">주일학교 선생님께 받은 달란트 현황입니다.</p>' +
          '<div style="text-align:center;background:#FBFAF7;border:1px solid #D6D5D2;border-radius:2px;padding:16px;margin-bottom:12px;">' +
          '<div style="font-size:.8rem;color:#61605D;">지금까지 모은 달란트</div>' +
          '<div style="font-size:1.9rem;font-weight:800;color:#777673;">' + won(total) + ' <span style="font-size:1rem;">달란트</span></div></div>' +
          (rows.length ?
            '<div style="overflow:auto;max-height:320px;"><table class="board-table" style="width:100%;border-collapse:collapse;font-size:.86rem;">' +
            '<thead><tr style="background:#FDFCF9;"><th style="text-align:left;padding:7px 8px;">날짜</th><th style="text-align:left;padding:7px 8px;">내용</th><th style="text-align:right;padding:7px 8px;">달란트</th></tr></thead><tbody>' +
            rows.map(function (r) {
              var a = Number(r.amount) || 0;
              return '<tr><td style="padding:6px 8px;white-space:nowrap;">' + esc(r.talent_date) + '</td><td style="padding:6px 8px;">' + esc(r.reason || '') + '</td>' +
                '<td style="padding:6px 8px;text-align:right;font-weight:700;color:' + (a < 0 ? '#A33A2A' : '#555555') + ';">' + (a > 0 ? '+' : '') + won(a) + '</td></tr>';
            }).join('') + '</tbody></table></div>' :
            '<p style="color:#A7A6A3;font-size:.86rem;">아직 받은 달란트가 없습니다.</p>') +
          // 학생 계정이 아닌데 달란트가 있다 = 어린이인데 교적의 주일학교 칸이 비어 있거나, 이름·생년월일이 바뀌어
          // 계정과 교적의 연결이 끊긴 경우(2026-09-30). 그러면 '나의 주일학교'(QT·필사·미션 인증) 칸이 나오지 않으므로 원인을 알려 준다.
          (!isSsStudent(ctx) && rows.length ? '<p id="ssLinkHint" style="font-size:.8rem;color:#8A8A86;margin:10px 0 0;line-height:1.7;">QT·필사·미션 인증을 올리는 칸이 보이지 않나요? 교적의 <b>주일학교</b> 칸이 비어 있거나, 이름·생년월일이 바뀌어 계정과 교적의 연결이 끊긴 것입니다. 교회 사무실이나 주일학교 선생님께 알려 주세요.</p>' : '') +
          '</div>';
      }).catch(function () { el.innerHTML = ''; });
  }

  /* ── 교사단: 주일학교 현황 + 어린이 달란트 관리 ── */
  function renderSsTeacher(el, ctx, me) {
    var roleLabel = ctx.title || ctx.role || '관리자';
    el.innerHTML =
      '<div class="form-card" style="padding:16px 18px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
      '<h3 style="margin:0;font-size:1rem;color:var(--accent,#111111);">주일학교 현황</h3>' +
      '<span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><a href="talent-market.html' + (ctx.isEditor ? '#manage' : '') + '" style="font-size:.8rem;font-weight:700;color:#6C6B68;text-decoration:none;border:1px solid #D1D0CD;border-radius:999px;padding:3px 11px;background:#fff">달란트 마켓</a><a href="ss-bulletin.html" target="_blank" rel="noopener" style="font-size:.8rem;font-weight:700;color:#6C6B68;text-decoration:none;border:1px solid #D1D0CD;border-radius:999px;padding:3px 11px;background:#fff">🧒 주보 만들기</a>' +
      '<span style="font-size:.78rem;background:#F9F8F5;color:#62615E;border-radius:999px;padding:3px 11px;">내 직분: ' + esc(roleLabel + (ctx.dept ? ' · ' + String(ctx.dept).split(',').join('·') + ' 담당' : '')) + '</span></span></div>' +
      '<div id="ssStats" style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0;"></div>' +
      '<div id="ssMissionBox" style="margin-bottom:14px;"></div>' +
      '<div id="ssBoardBox" style="margin-bottom:14px;"></div>' +
      '<div id="ssCertsBox" style="margin-bottom:14px;"></div>' +
      '<div id="ssStudentsBox"></div>' +
      '<p class="fin-msg" id="ssMsg" style="margin-top:8px;"></p></div>';
    loadSsMission(el, ctx, me);
    loadSsBoard(el, ctx, me);
    loadSsCerts(el, ctx, me);
    loadSsStudents(el, ctx, me);
    // 새 인증 푸시를 받을 수 있게 이 기기를 '교사 기기'로 태그 (apps-script/ss-cert-push.gs가 이 태그로 발송)
    if (window.ONESIGNAL_APP_ID) {
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(async function (OneSignal) {
        try { await OneSignal.User.addTag('ss_teacher', '1'); } catch (e) {}
      });
    }
  }
  function ssFlash(el, ok, txt) { var m = el.querySelector('#ssMsg'); if (m) { m.style.color = ok ? 'green' : '#A33A2A'; m.textContent = txt; } }

  /* ── 이번주 미션 — 교사단이 한 주에 하나 설정, 어린이가 인증하면 달란트 자동 지급 ──
   * 데이터: ss_missions (supabase/20260823_1500_ss_weekly_mission.sql)
   * SQL 미실행 등으로 테이블이 없으면 박스를 조용히 숨긴다(다른 SS 섹션과 동일). */
  function ssWeekStartStr() {
    var d = new Date(todayStr() + 'T00:00:00');
    d.setDate(d.getDate() - d.getDay());          // 이번 주 일요일
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  /* 여러 번 하는 미션을 부르는 말 — 필사로 세는지(by_pilsa) · 연속인지(consecutive). SQL 20261228_1800 */
  function ssMsHow(n, pilsa, seq) {
    return (pilsa ? '필사 ' : '') + (seq ? '연속 ' + n + '일' : pilsa ? n + '회' : '하루 1장 × ' + n + '일');
  }
  /* 지금까지 몇 번(연속이면 며칠째)인지 — 서버 ss_mission_progress 와 같은 셈. list: 그 주 필사 인증 또는 그 미션 인증 */
  function ssMsProgress(list, n, seq, today) {
    if (!seq) {
      var seen = {}; list.forEach(function (r) { seen[r.sub_date + '|' + (r.lesson || '')] = 1; });
      return Math.min(n, Object.keys(seen).length);
    }
    var has = {}; list.forEach(function (r) { has[r.sub_date] = 1; });
    var prev = null, run = 0, best = 0, last = null;
    Object.keys(has).sort().forEach(function (d) {
      var t = Date.parse(d + 'T00:00:00Z');
      run = prev !== null && t - prev === 86400000 ? run + 1 : 1;
      prev = t; last = t; if (run > best) best = run;
    });
    if (best >= n) return n;
    return last !== null && Date.parse(today + 'T00:00:00Z') - last <= 86400000 ? run : 0;
  }
  function loadSsMission(el, ctx, me) {
    var box = el.querySelector('#ssMissionBox'); if (!box) return;
    var ws = ssWeekStartStr();
    brFetch('ss_missions?select=*&week_start=eq.' + ws).then(function (rows) {
      var m = (rows || [])[0] || null;
      var editing = !m;                            // 아직 없으면 바로 입력 폼
      var opened = !!m;                            // 폼은 '미션 정하기'를 눌러야 펼침
      function head(btnHtml) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
          '<b style="font-size:.9rem;color:var(--accent,#111111);">이번주 미션</b>' + (btnHtml || '') + '</div>';
      }
      function draw() {
        var mCnt = m ? Math.max(1, Number(m.photo_count) || 1) : 1;
        var mDaily = m ? Math.max(0, Number(m.daily_days) || 0) : 0;   // 0=한 번에, n=여러 번(n회 · n일)
        var mPil = !!(m && m.by_pilsa && mDaily > 0), mSeq = !!(m && m.consecutive);   // 필사 인증으로 셈 · 연속(SQL 20261228_1800)
        var mQt = !!(m && m.by_qt);                                    // QT 인증으로 세는 7일 연속(SQL 20261226_2230)
        if (m && !editing) {
          box.innerHTML = head('<button type="button" class="btn btn-line" id="ssMsEdit" style="padding:3px 12px;font-size:.78rem;">수정</button>') +
            '<div style="border:1px solid #D6D5D2;background:#FBFAF7;border-radius:2px;padding:10px 12px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
            '<b style="font-size:.88rem;color:#61605D;">' + esc(m.title) + '</b>' +
            '<span style="display:flex;gap:5px;">' +
            (mDaily > 0 ? '<span style="font-size:.76rem;background:#fff;border:1px solid #D6D5D2;border-radius:999px;padding:2px 10px;color:#61605D;font-weight:700;">' + (mQt ? 'QT 7일 연속' : ssMsHow(mDaily, mPil, mSeq)) + '</span>' + (mQt ? '' : '<span style="font-size:.76rem;background:#fff;border:1px solid #D6D5D2;border-radius:999px;padding:2px 10px;color:#61605D;font-weight:700;">' + (mSeq ? '연속' : '비연속') + '</span>') : '') +
            (mDaily <= 0 && mCnt > 1 ? '<span style="font-size:.76rem;background:#fff;border:1px solid #D6D5D2;border-radius:999px;padding:2px 10px;color:#61605D;font-weight:700;">사진 ' + mCnt + '장</span>' : '') +
            '<span style="font-size:.76rem;background:#fff;border:1px solid #D6D5D2;border-radius:999px;padding:2px 10px;color:#777673;font-weight:700;">' + (mQt || mPil ? '추가 ' : '') + '달란트 ' + (Number(m.amount) || 1) + '개</span></span></div>' +
            (m.description ? '<div style="font-size:.82rem;color:#2C2B28;margin-top:5px;line-height:1.6;">' + esc(m.description).replace(/\n/g, '<br>') + '</div>' : '') +
            '<div style="font-size:.72rem;color:#A7A6A3;margin-top:5px;">' + esc(ws) + ' 주간 · ' + esc(m.created_by || '') + ' · ' +
            (mQt ? '주일~토요일 매일 QT 인증을 올리면 추가 달란트 자동 지급' : mPil ? (mSeq ? '필사 인증을 ' + mDaily + '일 이어서 올리면' : '토요일까지 필사 인증을 ' + mDaily + '회 올리면(날을 걸러도 됨)') + ' 추가 달란트 자동 지급' : mDaily > 0 ? '하루 1장씩 ' + (mSeq ? mDaily + '일을 이어서 채우면' : mDaily + '일을 채우면(날을 걸러도 됨)') + ' 달란트 자동 지급' : '어린이가 주중 언제든 한 번 인증하면 자동 지급') + '</div></div>';
          box.querySelector('#ssMsEdit').onclick = function () { editing = true; draw(); };
          return;
        }
        if (!opened) {
          box.innerHTML = head('<button type="button" class="btn btn-line" id="ssMsAdd" style="padding:3px 12px;font-size:.78rem;">＋ 미션 정하기</button>') +
            '<p style="color:#A7A6A3;font-size:.84rem;margin:4px 0 0;">이번 주 미션이 아직 없습니다. 한 주에 하나, 어린이들이 주중에 수행할 미션을 정해 주세요.</p>';
          box.querySelector('#ssMsAdd').onclick = function () { opened = true; draw(); };
          return;
        }
        box.innerHTML = head() +
          '<div style="border:1px solid #F7F6F3;border-radius:2px;padding:12px;">' +
          '<div class="af-field" style="margin-bottom:8px;"><label style="font-size:.78rem;color:#898885;">미션 이름</label>' +
          '<input type="text" id="ssMsTitle" maxlength="60" placeholder="예: 부모님 안마해 드리기" value="' + esc(m ? m.title : '') + '" style="width:100%;padding:8px 10px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;"></div>' +
          '<div class="af-field" style="margin-bottom:8px;"><label style="font-size:.78rem;color:#898885;">설명(선택)</label>' +
          '<textarea id="ssMsDesc" maxlength="300" placeholder="어떻게 하면 되는지, 인증샷은 무엇을 찍으면 되는지" style="width:100%;min-height:56px;padding:8px 10px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;">' + esc(m ? (m.description || '') : '') + '</textarea></div>' +
          '<div class="af-field" style="margin-bottom:8px;"><label style="font-size:.78rem;color:#898885;">달성 시 달란트</label>' +
          '<input type="number" id="ssMsAmt" min="1" max="100" value="' + esc(m ? m.amount : 3) + '" style="width:110px;padding:8px 10px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;"></div>' +
          '<div class="af-field" style="margin-bottom:8px;"><label style="font-size:.78rem;color:#898885;">미션 방식</label>' +
          '<select id="ssMsMode" style="width:100%;max-width:280px;padding:8px 10px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;background:#fff;">' +
          '<option value="once"' + (mDaily > 0 ? '' : ' selected') + '>한 번에 인증 (주 1회)</option>' +
          '<option value="qt"' + (mQt ? ' selected' : '') + '>QT 7일 연속 — QT 인증으로 셈</option>' +
          '<option value="pilsa"' + (mPil && !mQt ? ' selected' : '') + '>필사 여러 번 — 필사 인증으로 셈</option>' +
          '<option value="daily"' + (mDaily > 0 && !mQt && !mPil ? ' selected' : '') + '>미션 사진 여러 번 — 하루 1장씩</option></select></div>' +
          '<div class="af-field" id="ssMsSeqWrap" style="margin-bottom:8px;' + (mDaily > 0 && !mQt ? '' : 'display:none;') + '"><label style="font-size:.78rem;color:#898885;">연속 · 비연속</label>' +
          '<select id="ssMsSeq" style="width:100%;max-width:280px;padding:8px 10px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;background:#fff;">' +
          '<option value="0"' + (mSeq ? '' : ' selected') + '>비연속 — 이번 주 아무 날이나</option>' +
          '<option value="1"' + (mSeq ? ' selected' : '') + '>연속 — 하루도 거르지 않고 이어서</option></select></div>' +
          '<div class="af-field" id="ssMsCntWrap" style="margin-bottom:10px;' + (mDaily > 0 ? 'display:none;' : '') + '"><label style="font-size:.78rem;color:#898885;">인증 사진 개수(장)</label><div style="display:flex;align-items:center;gap:8px;">' +
          '<input type="number" id="ssMsCnt" min="1" max="5" value="' + mCnt + '" style="width:110px;padding:8px 10px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;">' +
          '<span style="font-size:.74rem;color:#A7A6A3;">예: 치우기 전·후 사진이면 2장</span></div></div>' +
          '<div class="af-field" id="ssMsDayWrap" style="margin-bottom:10px;' + (mDaily > 0 && !mQt ? '' : 'display:none;') + '"><label style="font-size:.78rem;color:#898885;">횟수</label><div style="display:flex;align-items:center;gap:8px;">' +
          '<input type="number" id="ssMsDays" min="2" max="7" value="' + (mDaily > 0 ? mDaily : 3) + '" style="width:110px;padding:8px 10px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;">' +
          '<span style="font-size:.74rem;color:#A7A6A3;">주일~토요일 안에 이만큼 채우면 성공 · 달란트는 채운 순간 한 번 지급</span></div></div>' +
          '<div style="display:flex;gap:8px;">' +
          '<button type="button" class="btn btn-solid" id="ssMsSave" style="padding:6px 16px;">저장</button>' +
          '<button type="button" class="btn btn-line" id="ssMsCancel" style="padding:6px 16px;">취소</button></div></div>';
        box.querySelector('#ssMsCancel').onclick = function () { editing = !!m ? false : true; opened = !!m; draw(); };
        // 방식에 따라 '사진 개수'(한 번에) ↔ '연속 · 비연속'과 '횟수'(여러 번) 입력을 번갈아 보여준다
        var modeSel = box.querySelector('#ssMsMode');
        modeSel.onchange = function () {
          box.querySelector('#ssMsCntWrap').style.display = modeSel.value === 'once' ? '' : 'none';
          var many = modeSel.value === 'daily' || modeSel.value === 'pilsa';
          box.querySelector('#ssMsDayWrap').style.display = many ? '' : 'none';
          box.querySelector('#ssMsSeqWrap').style.display = many ? '' : 'none';
        };
        box.querySelector('#ssMsSave').onclick = function () {
          var title = box.querySelector('#ssMsTitle').value.trim();
          var desc = box.querySelector('#ssMsDesc').value.trim();
          var amt = Math.max(1, Number(box.querySelector('#ssMsAmt').value) || 1);
          var byQt = modeSel.value === 'qt', byPil = modeSel.value === 'pilsa', daily = byQt || byPil || modeSel.value === 'daily';
          var seq = byQt || (daily && box.querySelector('#ssMsSeq').value === '1');
          var cnt = daily ? 1 : Math.min(5, Math.max(1, Number(box.querySelector('#ssMsCnt').value) || 1));
          var days = byQt ? 7 : daily ? Math.min(7, Math.max(2, Number(box.querySelector('#ssMsDays').value) || 3)) : 0;
          if (!title) { ssFlash(el, false, '미션 이름을 입력해 주세요.'); return; }
          function save(withCnt, withDays) {
            var body = { title: title, description: desc, amount: amt };
            if (withCnt) body.photo_count = cnt;
            if (withDays) { body.daily_days = days; body.by_qt = byQt; body.by_pilsa = byPil; body.consecutive = seq; }   // 0 = 한 번에 하는 미션
            if (!m) { body.week_start = ws; body.created_by = me.memberName || '관리자'; }
            return m
              ? brFetch('ss_missions?id=eq.' + m.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) })
              : brFetch('ss_missions', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
          }
          save(true, true).then(function () { ssFlash(el, true, '✓ 이번주 미션이 저장되었습니다.'); loadSsMission(el, ctx, me); })
            .catch(function (e) {
              // daily_days 칼럼이 아직 없으면(SQL 미실행) 연속 설정 없이 저장하고 안내
              if (/daily_days/.test(e.message || '')) {
                if (daily) { ssFlash(el, false, '연속미션을 쓰려면 supabase/20260906_1420_ss_mission_daily.sql 을 SQL Editor에서 먼저 실행해 주세요. (미션은 저장하지 않았어요)'); return; }
                save(true, false).then(function () { ssFlash(el, true, '✓ 이번주 미션이 저장되었습니다.'); loadSsMission(el, ctx, me); })
                  .catch(function (e2) { ssFlash(el, false, '미션 저장 실패: ' + e2.message); });
                return;
              }
              // photo_count 칼럼이 아직 없으면(SQL 미실행) 개수 없이 저장하고 안내
              if (/photo_count/.test(e.message || '')) {
                save(false, false).then(function () {
                  ssFlash(el, false, '미션은 저장됐지만 사진 개수는 저장하지 못했어요. supabase/20260830_1420_ss_mission_photo_count.sql 을 SQL Editor에서 실행한 뒤 다시 저장해 주세요.');
                  loadSsMission(el, ctx, me);
                }).catch(function (e2) { ssFlash(el, false, '미션 저장 실패: ' + e2.message); });
                return;
              }
              ssFlash(el, false, '미션 저장 실패: ' + e.message);
            });
        };
      }
      draw();
    }).catch(function () { box.innerHTML = ''; });
  }

  /* 현황판(공지) — 조회는 교사단, 편집은 부장·서기(+관리자) */
  function loadSsBoard(el, ctx, me) {
    var box = el.querySelector('#ssBoardBox'); if (!box) return;
    brFetch('ss_board?select=*&order=sort.asc,id.asc').then(function (rows) {
      rows = rows || [];
      var canEdit = !!ctx.isEditor;
      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
        '<b style="font-size:.9rem;color:var(--accent,#111111);">현황판</b>' +
        (canEdit ? '<button type="button" class="btn btn-line" id="ssBoardAdd" style="padding:3px 12px;font-size:.78rem;">＋ 항목 추가</button>' : '') + '</div>' +
        (rows.length ? rows.map(function (r) {
          return '<div style="border:1px solid #F7F6F3;border-radius:2px;padding:10px 12px;margin-bottom:8px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
            '<b style="font-size:.88rem;">' + esc(r.title) + '</b>' +
            (canEdit ? '<span style="white-space:nowrap;"><button type="button" class="btn btn-line ss-bd-edit" data-id="' + r.id + '" style="padding:2px 9px;font-size:.74rem;">수정</button> <button type="button" class="btn btn-line ss-bd-del" data-id="' + r.id + '" style="padding:2px 9px;font-size:.74rem;color:#A33A2A;">삭제</button></span>' : '') + '</div>' +
            (r.content ? '<div style="font-size:.84rem;color:#4F4E4B;margin-top:5px;line-height:1.7;">' + esc(r.content).replace(/\n/g, '<br>') + '</div>' : '') +
            (r.updated_by ? '<div style="font-size:.72rem;color:#A7A6A3;margin-top:5px;">' + esc(r.updated_by) + ' · ' + esc(String(r.updated_at || '').slice(0, 10)) + '</div>' : '') +
            '</div>';
        }).join('') : '<p style="color:#A7A6A3;font-size:.84rem;margin:4px 0 0;">' + (canEdit ? '아직 항목이 없습니다. ‘＋ 항목 추가’로 공지·현황을 올려 주세요.' : '아직 등록된 현황이 없습니다. (편집은 부장·서기)') + '</p>');
      if (!canEdit) return;
      var addBtn = box.querySelector('#ssBoardAdd');
      if (addBtn) addBtn.onclick = function () { ssBoardForm(el, ctx, me, null); };
      Array.prototype.forEach.call(box.querySelectorAll('.ss-bd-edit'), function (b) {
        var r = rows.filter(function (x) { return String(x.id) === b.dataset.id; })[0];
        b.onclick = function () { ssBoardForm(el, ctx, me, r); };
      });
      Array.prototype.forEach.call(box.querySelectorAll('.ss-bd-del'), function (b) {
        var r = rows.filter(function (x) { return String(x.id) === b.dataset.id; })[0];
        b.onclick = function () {
          if (!confirm('「' + (r ? r.title : '') + '」 항목을 삭제할까요?')) return;
          brFetch('ss_board?id=eq.' + b.dataset.id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
            .then(function () { loadSsBoard(el, ctx, me); })
            .catch(function (e) { ssFlash(el, false, '삭제 실패: ' + e.message); });
        };
      });
    }).catch(function () { box.innerHTML = ''; });
  }
  function ssBoardForm(el, ctx, me, row) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:40px 16px;overflow:auto;';
    ov.innerHTML = '<div class="form-card" style="max-width:480px;width:100%;background:#fff;margin:auto;padding:18px;">' +
      '<h3 style="margin:0 0 10px;color:var(--accent,#111111);font-size:1rem;">' + (row ? '현황판 수정' : '현황판 항목 추가') + '</h3>' +
      '<label style="display:block;font-size:.8rem;color:#898885;margin-bottom:4px;">제목</label>' +
      '<input type="text" id="ssbTitle" value="' + esc(row ? row.title : '') + '" placeholder="예: 8월 둘째 주 공과 안내" style="width:100%;padding:9px 11px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;margin-bottom:10px;box-sizing:border-box;">' +
      '<label style="display:block;font-size:.8rem;color:#898885;margin-bottom:4px;">내용</label>' +
      '<textarea id="ssbContent" rows="5" style="width:100%;padding:9px 11px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;box-sizing:border-box;">' + esc(row ? (row.content || '') : '') + '</textarea>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;"><button type="button" class="btn btn-line" id="ssbCancel">취소</button><button type="button" class="btn btn-solid" id="ssbSave">저장</button></div>' +
      '<p class="fin-msg" id="ssbMsg"></p></div>';
    document.body.appendChild(ov);
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.querySelector('#ssbCancel').onclick = close;
    ov.querySelector('#ssbSave').onclick = function () {
      var title = ov.querySelector('#ssbTitle').value.trim();
      var content = ov.querySelector('#ssbContent').value.trim();
      var msg = ov.querySelector('#ssbMsg');
      if (!title) { msg.style.color = '#A33A2A'; msg.textContent = '제목을 입력해 주세요.'; return; }
      msg.style.color = '#898885'; msg.textContent = '저장 중…';
      var body = { title: title, content: content, updated_by: me.memberName || '', updated_at: new Date().toISOString() };
      var req = row
        ? brFetch('ss_board?id=eq.' + row.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) })
        : brFetch('ss_board', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
      req.then(function () { close(); loadSsBoard(el, ctx, me); })
        .catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '저장 실패: ' + e.message; });
    };
  }

  /* 어린이 명단 + 달란트 관리(교사단) */
  function loadSsStudents(el, ctx, me) {
    var stats = el.querySelector('#ssStats'), box = el.querySelector('#ssStudentsBox');
    if (!box) return;
    box.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
    brFetch('rpc/ss_students', { method: 'POST', body: '{}' }).then(function (students) {
      var all = students || [];
      // 부서별로 보기 — 담당 부서가 정해진 교사는 그 부서부터(직책이 따로 있는 행정 간사는 전체부터), 「전체」를 누르면 모두(2027-01-02)
      var mine = String(ctx.dept || '').split(',').map(function (d) { return SS_DEPT_LEVEL[d.trim()]; }).filter(Boolean);
      if (el._ssLv == null) el._ssLv = ctx.title ? '' : mine.length > 1 ? 'mine' : (mine[0] || '');
      var lvOf = function (s) { return s.ss_role || '어린이'; };
      students = el._ssLv ? all.filter(function (s) { return el._ssLv === 'mine' ? mine.indexOf(lvOf(s)) >= 0 : lvOf(s) === el._ssLv; }) : all;
      var totalT = students.reduce(function (s, r) { return s + (Number(r.total) || 0); }, 0);
      // 학년별 인원(어린이·중학생·고등학생) — 교적의 '주일학교' 항목에서 온다.
      var byLevel = SS_LEVELS.map(function (lv) {
        return { lv: lv, n: all.filter(function (s) { return lvOf(s) === lv; }).length };
      }).filter(function (x) { return x.n; });
      if (stats) stats.innerHTML =
        statCard('학생', students.length + '명', '#111111') +
        statCard('교사진', (ctx.teacherCount || 0) + '명', '#555555') +
        statCard('달란트 총계', won(totalT), '#777673');
      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px;">' +
        '<b style="font-size:.9rem;color:var(--accent,#111111);">학생 달란트 관리' +
        (byLevel.length ? ' <span style="font-weight:400;font-size:.78rem;color:#898885;">' + byLevel.map(function (x) { return esc(x.lv) + ' ' + x.n; }).join(' · ') + '</span>' : '') + '</b>' +
        '<span style="display:flex;gap:6px;">' +
        '<button type="button" class="btn btn-line" id="ssItemsBtn" style="padding:3px 11px;font-size:.76rem;">항목 관리</button>' +
        (students.length ? '<button type="button" class="btn btn-solid" id="ssBulkBtn" style="padding:3px 11px;font-size:.76rem;">일괄 지급</button>' : '') +
        '</span></div>' +
        (all.length ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">' + (mine.length > 1 ? ['mine'] : []).concat([''], SS_LEVELS).map(function (lv) {
          var on = el._ssLv === lv, dept = Object.keys(SS_DEPT_LEVEL).filter(function (d) { return SS_DEPT_LEVEL[d] === lv; })[0] || (lv ? '내 담당' : '전체');
          return '<button type="button" class="btn ss-lv-tab" data-lv="' + lv + '" aria-pressed="' + on + '" style="padding:3px 12px;font-size:.76rem;border:1px solid ' + (on ? 'var(--accent,#111111)' : '#D9D8D5') + ';background:' + (on ? 'var(--accent,#111111)' : '#fff') + ';color:' + (on ? '#fff' : 'var(--accent,#111111)') + ';">' + dept + '</button>';
        }).join('') + '</div>' : '') +
        (students.length ?
          '<div style="display:flex;gap:6px;margin-bottom:8px;">' +
          '<button type="button" class="btn ss-view-tab" data-v="table" style="padding:3px 14px;font-size:.76rem;">표</button>' +
          '<button type="button" class="btn ss-view-tab" data-v="chart" style="padding:3px 14px;font-size:.76rem;">그래프</button>' +
          '</div><div id="ssStudentsView"></div>' :
          all.length ? '<p style="color:#A7A6A3;font-size:.84rem;">이 부서에는 아직 학생이 없습니다.</p>' :
          '<p style="color:#A7A6A3;font-size:.84rem;">교적에서 <b>주일학교</b>가 <b>어린이·중학생·고등학생</b>으로 지정된 교인이 아직 없습니다.<br>교적관리 → 교적 명단에서 학생의 이름을 클릭 → <b>수정</b> → ‘주일학교’ 항목을 지정해 주세요.</p>');
      Array.prototype.forEach.call(box.querySelectorAll('.ss-lv-tab'), function (b) { b.onclick = function () { el._ssLv = b.dataset.lv; loadSsStudents(el, ctx, me); }; });
      var itemsBtn = box.querySelector('#ssItemsBtn');
      if (itemsBtn) itemsBtn.onclick = function () { ssItemManager(); };
      var bulkBtn = box.querySelector('#ssBulkBtn');
      if (bulkBtn) bulkBtn.onclick = function () { ssBulkModal(el, ctx, me, students); };
      var view = box.querySelector('#ssStudentsView');
      if (!view) return;
      // 정렬 상태(머리글 클릭): 이름 가나다 / 생년월일 / 달란트
      var sortKey = 'name', sortDir = 1, curList = students.slice(), activeBtn = null;
      function sortedStudents() {
        var arr = students.slice();
        arr.sort(function (a, b) {
          var r = 0;
          if (sortKey === 'total') r = (Number(a.total) || 0) - (Number(b.total) || 0);
          else if (sortKey === 'birth') r = String(a.birth || '9999-99-99').localeCompare(String(b.birth || '9999-99-99'));
          else if (sortKey === 'level') r = ssLevelOrder(a.ss_role) - ssLevelOrder(b.ss_role) || String(a.name).localeCompare(String(b.name), 'ko');
          else r = String(a.name).localeCompare(String(b.name), 'ko');
          return r * sortDir;
        });
        return arr;
      }
      function tableHTML() {
        curList = sortedStudents();
        function th(k, label, align) {
          var mark = sortKey === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ' <span style="color:#CDCCC9;">↕</span>';
          return '<th class="ss-st-sort" data-s="' + k + '" style="text-align:' + (align || 'left') + ';padding:7px 8px;cursor:pointer;white-space:nowrap;" title="클릭하여 정렬">' + label + mark + '</th>';
        }
        return '<div style="overflow:auto;max-height:420px;"><table class="board-table" style="width:100%;border-collapse:collapse;font-size:.86rem;">' +
          '<thead><tr style="background:#FDFCF9;">' + th('name', '이름') + th('level', '학년') + th('birth', '생년월일') + th('total', '달란트', 'right') + '<th style="padding:7px 8px;"></th></tr></thead><tbody>' +
          curList.map(function (s, i) {
            var lv = s.ss_role || '어린이';
            return '<tr><td style="padding:6px 8px;"><a href="#" class="ss-st-name" data-i="' + i + '" title="기록 보기" style="color:var(--accent,#111111);font-weight:700;text-decoration:none;border-bottom:1px dashed #ABAAA7;">' + esc(s.name) + '</a></td>' +
              '<td style="padding:6px 8px;"><span style="font-size:.76rem;background:#fff3d6;color:#61605D;border-radius:999px;padding:2px 9px;white-space:nowrap;">' + esc(lv) + '</span></td>' +
              '<td style="padding:6px 8px;color:#898885;">' + esc(String(s.birth || '').slice(0, 10)) + '</td>' +
              '<td style="padding:6px 8px;text-align:right;font-weight:700;color:#777673;">' + won(s.total) + '</td>' +
              '<td style="padding:6px 8px;text-align:right;white-space:nowrap;"><button type="button" class="btn btn-line ss-st-open" data-i="' + i + '" style="padding:3px 11px;font-size:.76rem;">내역·지급</button></td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p style="color:#A7A6A3;font-size:.76rem;margin:6px 0 0;">이름을 클릭하면 출석률·QT·필사 등 기록을 볼 수 있습니다.</p>';
      }
      function chartHTML() {
        var sorted = students.slice().sort(function (a, b) { return (Number(b.total) || 0) - (Number(a.total) || 0); });
        var max = 1;
        sorted.forEach(function (s) { var t = Number(s.total) || 0; if (t > max) max = t; });
        return '<div style="border:1px solid #F7F6F3;border-radius:2px;padding:12px 14px;"><table style="width:100%;border-collapse:collapse;font-size:.86rem;">' +
          sorted.map(function (s) {
            var t = Number(s.total) || 0;
            var w = (Math.max(0, t) / max * 100).toFixed(1);
            return '<tr><td style="padding:6px 8px 6px 0;white-space:nowrap;">' + esc(s.name) + '</td>' +
              '<td style="width:55%;padding:6px 0;"><div style="background:#F5F4F1;border-radius:5px;height:14px;overflow:hidden;"><div style="width:' + w + '%;height:100%;background:#111111;"></div></div></td>' +
              '<td style="text-align:right;padding:6px 0 6px 8px;font-variant-numeric:tabular-nums;"><b style="color:' + (t < 0 ? '#A33A2A' : '#777673') + ';">' + won(t) + '</b></td></tr>';
          }).join('') + '</table></div>';
      }
      var tabs = box.querySelectorAll('.ss-view-tab');
      function show(which, btn) {
        activeBtn = btn;
        Array.prototype.forEach.call(tabs, function (x) { x.style.background = '#fff'; x.style.color = 'var(--accent,#111111)'; x.style.border = '1px solid #D9D8D5'; });
        btn.style.background = 'var(--accent,#111111)'; btn.style.color = '#fff'; btn.style.border = '1px solid var(--accent,#111111)';
        view.innerHTML = which === 'chart' ? chartHTML() : tableHTML();
        Array.prototype.forEach.call(view.querySelectorAll('.ss-st-open'), function (b) {
          b.onclick = function () { ssTalentModal(el, ctx, me, curList[Number(b.dataset.i)]); };
        });
        Array.prototype.forEach.call(view.querySelectorAll('.ss-st-name'), function (a) {
          a.onclick = function (e) { e.preventDefault(); ssChildDetail(el, ctx, me, curList[Number(a.dataset.i)]); };
        });
        Array.prototype.forEach.call(view.querySelectorAll('.ss-st-sort'), function (h) {
          h.onclick = function () {
            var k = h.dataset.s;
            if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
            show('table', activeBtn || tabs[0]);
          };
        });
      }
      Array.prototype.forEach.call(tabs, function (b) { b.onclick = function () { show(b.dataset.v, b); }; });
      if (tabs.length) show('table', tabs[0]);
    }).catch(function (e) { box.innerHTML = '<p style="color:#A7A6A3;font-size:.84rem;">학생 명단을 불러오지 못했습니다: ' + esc(e.message) + '</p>'; });
  }
  function ssTalentModal(el, ctx, me, student) {
    if (!student) return;
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:30px 16px;overflow:auto;';
    ov.innerHTML = '<div class="form-card" id="sstBox" style="max-width:520px;width:100%;background:#fff;margin:auto;padding:18px;"></div>';
    document.body.appendChild(ov);
    var box = ov.querySelector('#sstBox');
    var editing = null;   // 수정 중인 항목(null이면 새로 지급)
    function close() { ov.remove(); loadSsStudents(el, ctx, me); }   // 닫을 때 합계 새로고침
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    function draw() {
      box.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
      brFetch('ss_talents?select=*&member_key=eq.' + encodeURIComponent(student.member_key) + '&order=talent_date.desc,id.desc&limit=1000')
        .then(function (rows) {
          rows = rows || [];
          var total = rows.reduce(function (s, r) { return s + (Number(r.amount) || 0); }, 0);
          box.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
            '<h3 style="margin:0;color:var(--accent,#111111);font-size:1.02rem;">' + esc(student.name) + ' — ' + won(total) + ' 달란트</h3>' +
            '<button type="button" class="btn btn-line" id="sstClose" style="padding:4px 12px;">닫기</button></div>' +
            '<div style="background:#fafbfd;border:1px solid #F7F6F3;border-radius:2px;padding:12px;margin-bottom:12px;">' +
            '<b style="font-size:.84rem;color:var(--accent,#111111);">' + (editing ? '항목 수정' : '＋ 달란트 지급/차감') + '</b>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:end;">' +
            '<div style="flex:0 0 122px;"><label style="display:block;font-size:.74rem;color:#898885;margin-bottom:3px;">날짜</label><input type="date" id="sstDate" value="' + esc(editing ? editing.talent_date : todayStr()) + '" style="width:100%;padding:7px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;box-sizing:border-box;"></div>' +
            '<div style="flex:0 0 92px;"><label style="display:block;font-size:.74rem;color:#898885;margin-bottom:3px;">달란트(±)</label><input type="number" id="sstAmount" value="' + (editing ? (Number(editing.amount) || 0) : '') + '" placeholder="예: 5" style="width:100%;padding:7px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;box-sizing:border-box;"></div>' +
            '<div id="sstReasonWrap" style="flex:1;min-width:130px;"><label style="display:block;font-size:.74rem;color:#898885;margin-bottom:3px;">내용</label><input type="text" id="sstReason" value="' + esc(editing ? (editing.reason || '') : '') + '" placeholder="클릭하여 항목 선택" autocomplete="off" style="width:100%;padding:7px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;box-sizing:border-box;"></div>' +
            '<span style="white-space:nowrap;"><button type="button" class="btn btn-solid" id="sstSave" style="padding:7px 14px;">' + (editing ? '수정 저장' : '지급') + '</button>' + (editing ? ' <button type="button" class="btn btn-line" id="sstEditCancel" style="padding:7px 10px;">취소</button>' : '') + '</span></div>' +
            '<p style="font-size:.72rem;color:#A7A6A3;margin:6px 0 0;">차감은 음수로 입력하세요(예: -3).</p>' +
            '<p class="fin-msg" id="sstMsg"></p></div>' +
            (rows.length ?
              '<div style="overflow:auto;max-height:340px;"><table class="board-table" style="width:100%;border-collapse:collapse;font-size:.84rem;">' +
              '<thead><tr style="background:#FDFCF9;"><th style="text-align:left;padding:6px 8px;">날짜</th><th style="text-align:left;padding:6px 8px;">내용</th><th style="text-align:right;padding:6px 8px;">달란트</th><th style="padding:6px 8px;"></th></tr></thead><tbody>' +
              rows.map(function (r) {
                var a = Number(r.amount) || 0;
                return '<tr><td style="padding:5px 8px;white-space:nowrap;">' + esc(r.talent_date) + '</td><td style="padding:5px 8px;">' + esc(r.reason || '') + (r.created_by ? ' <span style="color:#CDCCC9;font-size:.72rem;">· ' + esc(r.created_by) + '</span>' : '') + '</td>' +
                  '<td style="padding:5px 8px;text-align:right;font-weight:700;color:' + (a < 0 ? '#A33A2A' : '#555555') + ';">' + (a > 0 ? '+' : '') + won(a) + '</td>' +
                  '<td style="padding:5px 8px;text-align:right;white-space:nowrap;"><button type="button" class="btn btn-line sst-edit" data-id="' + r.id + '" style="padding:2px 8px;font-size:.72rem;">수정</button> <button type="button" class="btn btn-line sst-del" data-id="' + r.id + '" style="padding:2px 8px;font-size:.72rem;color:#A33A2A;">삭제</button></td></tr>';
              }).join('') + '</tbody></table></div>' :
              '<p style="color:#A7A6A3;font-size:.84rem;">아직 지급한 달란트가 없습니다.</p>');
          box.querySelector('#sstClose').onclick = close;
          attachItemPicker(box.querySelector('#sstReasonWrap'), box.querySelector('#sstReason'), box.querySelector('#sstAmount'));
          var msg = box.querySelector('#sstMsg');
          function fail(t) { msg.style.color = '#A33A2A'; msg.textContent = t; }
          box.querySelector('#sstSave').onclick = function () {
            var d = box.querySelector('#sstDate').value;
            var amt = Number(box.querySelector('#sstAmount').value);
            var rsn = box.querySelector('#sstReason').value.trim();
            if (!d) { fail('날짜를 선택해 주세요.'); return; }
            if (!amt) { fail('달란트를 숫자로 입력해 주세요(차감은 음수).'); return; }
            msg.style.color = '#898885'; msg.textContent = '저장 중…';
            var req = editing
              ? brFetch('ss_talents?id=eq.' + editing.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ amount: amt, reason: rsn, talent_date: d }) })
              : brFetch('ss_talents', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ member_key: student.member_key, child_name: student.name, amount: amt, reason: rsn, talent_date: d, created_by: me.memberName || '' }) });
            req.then(function () { editing = null; draw(); }).catch(function (e) { fail('저장 실패: ' + e.message); });
          };
          var ec = box.querySelector('#sstEditCancel');
          if (ec) ec.onclick = function () { editing = null; draw(); };
          Array.prototype.forEach.call(box.querySelectorAll('.sst-edit'), function (b) {
            b.onclick = function () { editing = rows.filter(function (x) { return String(x.id) === b.dataset.id; })[0] || null; draw(); };
          });
          Array.prototype.forEach.call(box.querySelectorAll('.sst-del'), function (b) {
            b.onclick = function () {
              if (!confirm('이 달란트 항목을 삭제할까요?')) return;
              brFetch('ss_talents?id=eq.' + b.dataset.id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
                .then(function () { draw(); }).catch(function (e) { fail('삭제 실패: ' + e.message); });
            };
          });
        }).catch(function (e) {
          box.innerHTML = '<p style="color:#A33A2A;">불러오기 실패: ' + esc(e.message) + '</p><button type="button" class="btn btn-line" id="sstClose">닫기</button>';
          var c = box.querySelector('#sstClose'); if (c) c.onclick = close;
        });
    }
    draw();
  }

  /* ── 어린이 기록 카드: 출석률(%)·QT·필사·항목별 집계 (이름 클릭 시) ── */
  function ssWeekSunday(dstr) {
    var d = new Date(String(dstr).slice(0, 10) + 'T00:00:00');
    if (isNaN(d.getTime())) return null;
    d.setDate(d.getDate() - d.getDay());   // 그 주의 주일(일요일)
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function ssChildDetail(el, ctx, me, s) {
    if (!s) return;
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:30px 16px;overflow:auto;';
    ov.innerHTML = '<div class="form-card" id="scdBox" style="max-width:560px;width:100%;background:#fff;margin:auto;padding:18px;"><p class="qt-loading">불러오는 중…</p></div>';
    document.body.appendChild(ov);
    var box = ov.querySelector('#scdBox');
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    Promise.all([
      brFetch('ss_talents?select=id,amount,reason,talent_date,created_by&member_key=eq.' + encodeURIComponent(s.member_key) + '&order=talent_date.desc,id.desc&limit=1000'),
      brFetch('ss_submissions?select=id,stype,sub_date,confirmed_by,liked_by&member_key=eq.' + encodeURIComponent(s.member_key) + '&order=sub_date.desc,id.desc&limit=500'),
      brFetch('attendance?select=att_date,service,late&member_key=eq.' + encodeURIComponent(s.member_key) + '&service=eq.' + encodeURIComponent('주일학교') + '&att_date=gte.' + todayStr().slice(0, 4) + '-01-01&order=att_date.asc&limit=500').catch(function () { return null; }),
      brFetch('rpc/attendance_ss_days', { method: 'POST', body: JSON.stringify({ p_year: Number(todayStr().slice(0, 4)) }) }).catch(function () { return []; })
    ]).then(function (res) {
      var tal = res[0] || [], certs = res[1] || [];
      // 올해 주일학교 출석 — attendance 표(달란트 '출석' 과 트리거로 연동) 기준. 표를 못 읽으면 달란트 기록으로 대신 센다
      var yr = todayStr().slice(0, 4);
      var attRows = res[2] || tal.filter(function (r) { return String(r.reason || '').indexOf('출석') >= 0 && String(r.talent_date).slice(0, 4) === yr; })
        .map(function (r) { return { att_date: String(r.talent_date).slice(0, 10), service: '주일학교', late: String(r.reason).indexOf('지각') >= 0 }; });
      var ssDays = (res[3] || []).map(function (d) { return typeof d === 'string' ? d : (d.attendance_ss_days || ''); }).filter(Boolean);
      var att = attStats(attCountDays(ssDays, attRows), attRows);
      var total = tal.reduce(function (x, r) { return x + (Number(r.amount) || 0); }, 0);
      // QT·필사 집계
      var ym = monthKey(todayStr());
      function certStat(t) {
        var all = certs.filter(function (r) { return r.stype === t; });
        return { all: all.length, month: all.filter(function (r) { return monthKey(r.sub_date) === ym; }).length };
      }
      var qt = certStat('QT'), pil = certStat('필사');
      // 항목별 집계(달란트 사유 기준)
      var byReason = {};
      tal.forEach(function (r) { var k = r.reason || '(내용 없음)'; if (!byReason[k]) byReason[k] = { cnt: 0, sum: 0 }; byReason[k].cnt++; byReason[k].sum += Number(r.amount) || 0; });
      var reasons = Object.keys(byReason).sort(function (a, b) { return byReason[b].cnt - byReason[a].cnt; });
      // 자녀 화면과 같은 방식 — 처음엔 출석·달란트 그래프와 인증 횟수 한 줄, 자세한 표는 상세 보기 안(2026-09-29)
      var sec = function (title, note, right) {
        return '<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;border-top:1px solid #E6E5E1;padding-top:12px;margin-top:12px"><b style="font-size:.95rem;color:var(--accent,#111111)">' + title + '</b>' +
          (note ? '<span style="font-size:.76rem;color:#8A8A86">' + note + '</span>' : '') + (right || '') + '</div>';
      };
      var sub = function (t) { return '<b style="font-size:.86rem;color:var(--accent,#111111);display:block;margin:14px 0 4px">' + t + '</b>'; };
      var empty = function (t) { return '<p style="color:#A7A6A3;font-size:.84rem;margin:0">' + t + '</p>'; };
      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<h3 style="margin:0;color:var(--accent,#111111);font-size:1.05rem;">' + esc(s.name) + ' <span style="font-size:.8rem;color:#898885;font-weight:400;">' + esc(String(s.birth || '').slice(0, 10)) + '</span></h3>' +
        '<button type="button" class="btn btn-line" id="scdClose" style="padding:4px 12px;">닫기</button></div>' +
        // 출석
        sec('올해 출석', '1월부터', attRateHead(att)) + attGraph(att, true, '주일') +
        // 달란트
        sec('달란트', '', '<span style="margin-left:auto;white-space:nowrap"><span style="font-size:.78rem;color:#8A8A86">모은 달란트 </span><span style="font-size:1.5rem;font-weight:800;color:#777673">' + won(total) + '</span></span>') +
        talentGraph(tal) +
        // 인증 — 숫자 한 줄
        sec('인증', '', '<span style="margin-left:auto;font-size:.86rem;color:#333333">QT <b>' + qt.all + '</b>회 · 필사 <b>' + pil.all + '</b>회 <span style="color:#8A8A86">(이번 달 ' + qt.month + ' · ' + pil.month + ')</span></span>') +
        // 교사 작업 단추는 늘 보이게
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">' +
        '<button type="button" class="btn btn-solid" id="scdLedger" style="padding:7px 14px;">달란트 내역·지급</button>' +
        '<button type="button" class="btn btn-line" id="scdItems" style="padding:7px 14px;">항목 관리</button></div>' +
        '<details style="margin-top:14px;border-top:1px solid #E6E5E1;padding-top:10px">' +
        '<summary style="cursor:pointer;font-size:.9rem;color:var(--accent,#111111);font-weight:700">상세 보기 — 출석 횟수 · 항목별 달란트 · 달란트 기록 · 최근 인증</summary>' +
        sub('출석 횟수 · 날짜') +
        (att.days.length ? attNumbers(att) + attDetail(attRows) : empty('아직 출석 기록이 없습니다.')) +
        '<p style="font-size:.72rem;color:#A7A6A3;margin:6px 0 0;">‘출석’·‘출석(지각)’ 달란트를 준 날이 출석이고, 모인 날은 그날 어린이 한 명이라도 출석한 날입니다. 부모·어린이 화면과 같은 숫자입니다.</p>' +
        sub('항목별 달란트') +
        (reasons.length ?
          '<div style="overflow:auto;max-height:220px;"><table class="board-table" style="width:100%;border-collapse:collapse;font-size:.84rem;">' +
          '<thead><tr style="background:#FDFCF9;"><th style="text-align:left;padding:6px 8px;">항목</th><th style="text-align:right;padding:6px 8px;">횟수</th><th style="text-align:right;padding:6px 8px;">달란트 합계</th></tr></thead><tbody>' +
          reasons.map(function (k) {
            var g = byReason[k];
            return '<tr><td style="padding:5px 8px;">' + esc(k) + '</td><td style="padding:5px 8px;text-align:right;">' + g.cnt + '회</td><td style="padding:5px 8px;text-align:right;font-weight:700;color:' + (g.sum < 0 ? '#A33A2A' : '#555555') + ';">' + (g.sum > 0 ? '+' : '') + won(g.sum) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : empty('아직 기록이 없습니다.')) +
        sub('달란트 기록') + talentTable(tal) +
        sub('최근 인증') +
        (certs.length ?
          '<div style="overflow:auto;max-height:180px;">' +
          certs.slice(0, 10).map(function (r) {
            return '<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 2px;border-bottom:1px dashed #F9F8F5;font-size:.82rem;">' +
              '<span>' + certPill(r.stype) + ' <span style="color:#898885;">' + esc(r.sub_date) + '</span></span>' +
              '<span>' + ((r.liked_by || []).length ? '<span style="color:#555555;">좋아요 ' + (r.liked_by || []).length + '</span> ' : '') +
              (r.confirmed_by ? '<span style="color:#555555;font-weight:700;">✓ 확인</span>' : '<span style="color:#A7A6A3;">대기</span>') + '</span></div>';
          }).join('') + '</div>' : empty('아직 올린 인증이 없습니다.')) +
        '</details>';
      box.querySelector('#scdClose').onclick = close;
      box.querySelector('#scdLedger').onclick = function () { close(); ssTalentModal(el, ctx, me, s); };
      box.querySelector('#scdItems').onclick = function () { ssItemManager(); };
    }).catch(function (e) {
      box.innerHTML = '<p style="color:#A33A2A;">기록을 불러오지 못했습니다: ' + esc(e.message) + '</p><button type="button" class="btn btn-line" id="scdClose">닫기</button>';
      var c = box.querySelector('#scdClose'); if (c) c.onclick = close;
    });
  }

  /* ── 달란트 항목(프리셋): '내용' 클릭 시 목록 표시 + 교사단이 추가/수정/삭제 ── */
  var SS_ITEMS = null;   // 캐시(항목 관리에서 변경 시 무효화)
  function loadSsItems(force) {
    if (SS_ITEMS && !force) return Promise.resolve(SS_ITEMS);
    return brFetch('ss_talent_items?select=*&order=sort.asc,id.asc')
      .then(function (rows) { SS_ITEMS = rows || []; return SS_ITEMS; })
      .catch(function () { SS_ITEMS = []; return SS_ITEMS; });
  }
  // reasonInp 클릭/포커스 → wrap 아래에 항목 드롭다운. 선택하면 내용+달란트 자동 입력.
  function attachItemPicker(wrap, reasonInp, amountInp) {
    if (!wrap || !reasonInp) return;
    var dd = document.createElement('div');
    dd.style.cssText = 'position:absolute;top:100%;left:0;right:0;background:#fff;border:1px solid #D9D8D5;border-radius:2px;box-shadow:0 6px 18px rgba(0,0,0,.14);z-index:60;max-height:210px;overflow:auto;display:none;margin-top:2px;';
    wrap.style.position = 'relative';
    wrap.appendChild(dd);
    function render() {
      loadSsItems().then(function (items) {
        dd.innerHTML = (items.length ? items.map(function (it) {
          var a = Number(it.amount) || 0;
          return '<div class="ssi-opt" data-name="' + esc(it.name) + '" data-amount="' + a + '" style="padding:8px 11px;cursor:pointer;display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid #FAF9F6;font-size:.86rem;"><span>' + esc(it.name) + '</span><b style="color:#777673;">' + (a > 0 ? '+' : '') + a + '</b></div>';
        }).join('') : '<div style="padding:9px 11px;color:#A7A6A3;font-size:.82rem;">등록된 항목이 없습니다. ‘항목 관리’에서 추가해 주세요.</div>');
        Array.prototype.forEach.call(dd.querySelectorAll('.ssi-opt'), function (o) {
          o.addEventListener('mousedown', function (e) {   // blur보다 먼저 처리되도록 mousedown 사용
            e.preventDefault();
            reasonInp.value = o.dataset.name;
            if (amountInp && Number(o.dataset.amount)) amountInp.value = o.dataset.amount;
            dd.style.display = 'none';
          });
        });
      });
    }
    function open() { render(); dd.style.display = 'block'; }
    reasonInp.addEventListener('focus', open);
    reasonInp.addEventListener('click', open);
    reasonInp.addEventListener('blur', function () { setTimeout(function () { dd.style.display = 'none'; }, 160); });
  }

  /* 항목 관리(교사단): 추가·수정·삭제. onClose: 닫힐 때 호출(버튼 목록 새로고침용) */
  function ssItemManager(onClose) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:30px 16px;overflow:auto;';
    ov.innerHTML = '<div class="form-card" id="ssiBox" style="max-width:440px;width:100%;background:#fff;margin:auto;padding:18px;"></div>';
    document.body.appendChild(ov);
    var box = ov.querySelector('#ssiBox');
    var editing = null;
    function close() { ov.remove(); if (onClose) onClose(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    function draw() {
      box.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
      loadSsItems(true).then(function (items) {
        box.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
          '<h3 style="margin:0;color:var(--accent,#111111);font-size:1rem;">달란트 항목 관리</h3>' +
          '<button type="button" class="btn btn-line" id="ssiClose" style="padding:4px 12px;">닫기</button></div>' +
          '<p style="color:var(--ink-soft);font-size:.8rem;margin:0 0 10px;">자주 쓰는 항목을 등록해 두면, 지급할 때 ‘내용’ 칸을 클릭해 바로 고를 수 있습니다.</p>' +
          '<div style="background:#fafbfd;border:1px solid #F7F6F3;border-radius:2px;padding:12px;margin-bottom:12px;">' +
          '<b style="font-size:.84rem;color:var(--accent,#111111);">' + (editing ? '항목 수정' : '＋ 새 항목') + '</b>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:end;">' +
          '<div style="flex:1;min-width:130px;"><label style="display:block;font-size:.74rem;color:#898885;margin-bottom:3px;">이름</label><input type="text" id="ssiName" value="' + esc(editing ? editing.name : '') + '" placeholder="예: 출석" style="width:100%;padding:7px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;box-sizing:border-box;"></div>' +
          '<div style="flex:0 0 92px;"><label style="display:block;font-size:.74rem;color:#898885;margin-bottom:3px;">달란트(±)</label><input type="number" id="ssiAmount" value="' + (editing ? (Number(editing.amount) || 0) : '') + '" placeholder="예: 1" style="width:100%;padding:7px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;box-sizing:border-box;"></div>' +
          '<span style="white-space:nowrap;"><button type="button" class="btn btn-solid" id="ssiSave" style="padding:7px 14px;">' + (editing ? '수정 저장' : '추가') + '</button>' + (editing ? ' <button type="button" class="btn btn-line" id="ssiEditCancel" style="padding:7px 10px;">취소</button>' : '') + '</span></div>' +
          '<p class="fin-msg" id="ssiMsg"></p></div>' +
          (items.length ?
            '<table class="board-table" style="width:100%;border-collapse:collapse;font-size:.86rem;">' +
            '<thead><tr style="background:#FDFCF9;"><th style="text-align:left;padding:6px 8px;">항목</th><th style="text-align:right;padding:6px 8px;">달란트</th><th style="padding:6px 8px;"></th></tr></thead><tbody>' +
            items.map(function (it) {
              var a = Number(it.amount) || 0;
              return '<tr><td style="padding:6px 8px;">' + esc(it.name) + '</td>' +
                '<td style="padding:6px 8px;text-align:right;font-weight:700;color:' + (a < 0 ? '#A33A2A' : '#555555') + ';">' + (a > 0 ? '+' : '') + a + '</td>' +
                '<td style="padding:6px 8px;text-align:right;white-space:nowrap;"><button type="button" class="btn btn-line ssi-edit" data-id="' + it.id + '" style="padding:2px 8px;font-size:.72rem;">수정</button> <button type="button" class="btn btn-line ssi-del" data-id="' + it.id + '" style="padding:2px 8px;font-size:.72rem;color:#A33A2A;">삭제</button></td></tr>';
            }).join('') + '</tbody></table>' :
            '<p style="color:#A7A6A3;font-size:.84rem;">등록된 항목이 없습니다. 위에서 추가해 주세요.</p>');
        box.querySelector('#ssiClose').onclick = close;
        var msg = box.querySelector('#ssiMsg');
        function fail(t) { msg.style.color = '#A33A2A'; msg.textContent = t; }
        box.querySelector('#ssiSave').onclick = function () {
          var nm = box.querySelector('#ssiName').value.trim();
          var amt = Number(box.querySelector('#ssiAmount').value);
          if (!nm) { fail('이름을 입력해 주세요.'); return; }
          if (!amt) { fail('달란트를 숫자로 입력해 주세요(차감 항목은 음수).'); return; }
          msg.style.color = '#898885'; msg.textContent = '저장 중…';
          var req = editing
            ? brFetch('ss_talent_items?id=eq.' + editing.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ name: nm, amount: amt }) })
            : brFetch('ss_talent_items', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ name: nm, amount: amt, sort: items.length + 1 }) });
          req.then(function () { editing = null; SS_ITEMS = null; draw(); }).catch(function (e) { fail('저장 실패: ' + e.message); });
        };
        var ec = box.querySelector('#ssiEditCancel');
        if (ec) ec.onclick = function () { editing = null; draw(); };
        Array.prototype.forEach.call(box.querySelectorAll('.ssi-edit'), function (b) {
          b.onclick = function () { editing = items.filter(function (x) { return String(x.id) === b.dataset.id; })[0] || null; draw(); };
        });
        Array.prototype.forEach.call(box.querySelectorAll('.ssi-del'), function (b) {
          var it = items.filter(function (x) { return String(x.id) === b.dataset.id; })[0];
          b.onclick = function () {
            if (!confirm('「' + (it ? it.name : '') + '」 항목을 삭제할까요? (이미 지급한 달란트 기록은 그대로 남습니다)')) return;
            brFetch('ss_talent_items?id=eq.' + b.dataset.id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
              .then(function () { SS_ITEMS = null; draw(); }).catch(function (e) { fail('삭제 실패: ' + e.message); });
          };
        });
      });
    }
    draw();
  }

  /* 일괄 지급: 어린이 여러 명 선택 → 같은 항목·달란트를 한 번에 등록 */
  function ssBulkModal(el, ctx, me, students) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:30px 16px;overflow:auto;';
    ov.innerHTML = '<div class="form-card" id="ssbkBox" style="max-width:560px;width:100%;background:#fff;margin:auto;padding:18px;"></div>';
    document.body.appendChild(ov);
    var box = ov.querySelector('#ssbkBox');
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
      '<h3 style="margin:0;color:var(--accent,#111111);font-size:1rem;">달란트 일괄 지급</h3>' +
      '<button type="button" class="btn btn-line" id="ssbkClose" style="padding:4px 12px;">닫기</button></div>' +
      '<p style="color:var(--ink-soft);font-size:.8rem;margin:0 0 10px;">항목 버튼을 누르면 달란트·내용이 채워집니다. 학생을 선택하고 지급하면 모두에게 한 번에 등록됩니다.</p>' +
      '<div id="ssbkItems" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;"></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-bottom:10px;">' +
      '<div style="flex:0 0 122px;"><label style="display:block;font-size:.74rem;color:#898885;margin-bottom:3px;">날짜</label><input type="date" id="ssbkDate" value="' + esc(todayStr()) + '" style="width:100%;padding:7px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;box-sizing:border-box;"></div>' +
      '<div style="flex:0 0 92px;"><label style="display:block;font-size:.74rem;color:#898885;margin-bottom:3px;">달란트(±)</label><input type="number" id="ssbkAmount" placeholder="예: 1" style="width:100%;padding:7px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;box-sizing:border-box;"></div>' +
      '<div id="ssbkReasonWrap" style="flex:1;min-width:140px;"><label style="display:block;font-size:.74rem;color:#898885;margin-bottom:3px;">내용</label><input type="text" id="ssbkReason" placeholder="클릭하여 항목 선택" autocomplete="off" style="width:100%;padding:7px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;box-sizing:border-box;"></div></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
      '<b style="font-size:.84rem;color:var(--accent,#111111);">학생 선택</b>' +
      '<label class="sw" style="font-size:.8rem;"><input type="checkbox" id="ssbkAll"> 전체 선택</label></div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px;border:1px solid #F7F6F3;border-radius:2px;padding:10px;max-height:220px;overflow:auto;margin-bottom:12px;">' +
      students.map(function (s, i) {
        return '<label style="display:flex;align-items:center;gap:6px;font-size:.86rem;cursor:pointer;"><input type="checkbox" class="ssbk-kid" data-i="' + i + '"> ' + esc(s.name) + '</label>';
      }).join('') + '</div>' +
      '<div style="display:flex;gap:10px;align-items:center;"><button type="button" class="btn btn-solid" id="ssbkSave" style="padding:8px 16px;">선택한 학생에게 지급</button><span class="fin-msg" id="ssbkMsg"></span></div>';
    box.querySelector('#ssbkClose').onclick = close;
    attachItemPicker(box.querySelector('#ssbkReasonWrap'), box.querySelector('#ssbkReason'), box.querySelector('#ssbkAmount'));
    // 항목 버튼(칩): 누르면 달란트·내용 자동 입력. '항목 관리'로 버튼 추가/삭제.
    function renderChips() {
      var wrap = box.querySelector('#ssbkItems'); if (!wrap) return;
      loadSsItems(true).then(function (items) {
        wrap.innerHTML = items.map(function (it, i) {
          var a = Number(it.amount) || 0;
          return '<button type="button" class="ssbk-chip" data-i="' + i + '" style="border:1px solid #BFBEBB;background:#FBFAF7;color:#61605D;border-radius:0;padding:5px 13px;font:inherit;font-size:.82rem;cursor:pointer;">' + esc(it.name) + ' <b>' + (a > 0 ? '+' : '') + a + '</b></button>';
        }).join('') +
        '<button type="button" id="ssbkManage" style="border:1px dashed #D9D8D5;background:#fff;color:#898885;border-radius:0;padding:5px 13px;font:inherit;font-size:.82rem;cursor:pointer;">항목 관리</button>';
        Array.prototype.forEach.call(wrap.querySelectorAll('.ssbk-chip'), function (c) {
          c.onclick = function () {
            var it = items[Number(c.dataset.i)]; if (!it) return;
            box.querySelector('#ssbkAmount').value = Number(it.amount) || 0;
            box.querySelector('#ssbkReason').value = it.name;
            Array.prototype.forEach.call(wrap.querySelectorAll('.ssbk-chip'), function (x) { x.style.background = '#FBFAF7'; x.style.borderColor = '#BFBEBB'; });
            c.style.background = '#F1D6B5'; c.style.borderColor = '#777673';
          };
        });
        var mg = wrap.querySelector('#ssbkManage');
        if (mg) mg.onclick = function () { ssItemManager(renderChips); };
      });
    }
    renderChips();
    var allChk = box.querySelector('#ssbkAll'), kids = box.querySelectorAll('.ssbk-kid');
    allChk.onchange = function () { Array.prototype.forEach.call(kids, function (c) { c.checked = allChk.checked; }); };
    var msg = box.querySelector('#ssbkMsg');
    function fail(t) { msg.style.color = '#A33A2A'; msg.textContent = t; }
    box.querySelector('#ssbkSave').onclick = function () {
      var d = box.querySelector('#ssbkDate').value;
      var amt = Number(box.querySelector('#ssbkAmount').value);
      var rsn = box.querySelector('#ssbkReason').value.trim();
      var sel = [];
      Array.prototype.forEach.call(kids, function (c) { if (c.checked) { var s = students[Number(c.dataset.i)]; if (s) sel.push(s); } });
      if (!d) { fail('날짜를 선택해 주세요.'); return; }
      if (!amt) { fail('달란트를 숫자로 입력해 주세요(차감은 음수).'); return; }
      if (!sel.length) { fail('학생을 한 명 이상 선택해 주세요.'); return; }
      msg.style.color = '#898885'; msg.textContent = sel.length + '명에게 지급 중…';
      var rows = sel.map(function (s) {
        return { member_key: s.member_key, child_name: s.name, amount: amt, reason: rsn, talent_date: d, created_by: me.memberName || '' };
      });
      brFetch('ss_talents', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rows) })
        .then(function () {
          msg.style.color = 'green'; msg.textContent = '✓ ' + sel.length + '명에게 ' + (amt > 0 ? '+' : '') + amt + ' 달란트 지급 완료';
          setTimeout(function () { close(); loadSsStudents(el, ctx, me); }, 700);
        })
        .catch(function (e) { fail('지급 실패: ' + e.message); });
    };
  }

  /* ================= QT·필사 인증 (인증샷 → R2, 기록 → ss_submissions) ================= */
  var TYPE_COLOR = { 'QT': '#62615E', '필사': '#555555', '미션': '#777673' };  // 달력 점 색
  function certPill(stype, lesson) {
    if (lesson) return certPill(stype) + '<span style="font-size:.78rem;color:#333333" title="' + esc(pilsaName(lesson)) + '">' + pad2(lesson) + '과</span>';
    var qt = stype === 'QT', ms = stype === '미션';
    return '<span style="font-size:.72rem;font-weight:700;border-radius:999px;padding:2px 9px;background:' + (ms ? '#fdf3e0' : qt ? '#F9F8F5' : '#FCFBF8') + ';color:' + (ms ? '#777673' : qt ? '#62615E' : '#555555') + ';">' + esc(stype) + '</span>';
  }
  // 인증샷 목록 — 여러 장 미션(photos 배열)이면 전부, 아니면 photo_url 한 장
  function certPhotos(r) {
    var ps = (Array.isArray(r.photos) ? r.photos : []).filter(function (p) { return p && p.url; });
    if (!ps.length && r.photo_url) ps = [{ url: r.photo_url, key: r.photo_key || '' }];
    return ps;
  }
  function certThumb(r, size) {
    size = size || 56;
    var ps = certPhotos(r);
    if (!ps.length) return '<div style="width:' + size + 'px;height:' + size + 'px;border-radius:2px;background:#FAF9F6;display:flex;align-items:center;justify-content:center;color:#A7A6A3;flex:0 0 auto;">사진</div>';
    if (ps.length > 2) size = Math.min(size, 44);   // 여러 장이면 줄이 넘치지 않게 조금 작게
    return '<span style="display:flex;gap:4px;flex:0 0 auto;">' + ps.map(function (p) {
      return '<a href="' + esc(p.url) + '" target="_blank" rel="noopener"><img src="' + esc(p.url) + '" alt="인증샷" loading="lazy" style="width:' + size + 'px;height:' + size + 'px;border-radius:2px;object-fit:cover;border:1px solid #F5F4F1;display:block;"></a>';
    }).join('') + '</span>';
  }
  // 인증 삭제 시 R2 사진 파일도 정리(여러 장이면 전부)
  function certRemoveFiles(r) {
    if (!r || !window.ChurchUpload) return;
    var keys = (Array.isArray(r.photos) ? r.photos : []).map(function (p) { return p && p.key; }).filter(Boolean);
    if (!keys.length && r.photo_key) keys = [r.photo_key];
    keys.forEach(function (k) { ChurchUpload.remove(k); });
  }
  function monthKey(d) { return String(d || '').slice(0, 7); }

  // 교사 화면 인증 줄의 '좋아요 이름' 표시 — 그릴 때와 하트를 누른 뒤 갱신할 때 함께 쓴다
  function likeLine(r) {
    var names = r.liked_by || [];
    return (names.length ? '좋아요 ' + names.map(esc).join(', ') : '아직 좋아요가 없습니다') +
      (r.confirmed_by ? ' · <span style="color:#555555;font-weight:700;">✓ ' + esc(r.confirmed_by) + ' 확인</span>' : '');
  }
  function likeBtnStyle(mine) { return 'padding:3px 10px;font-size:.78rem;' + (mine ? 'background:#fdeef5;border-color:#555555;color:#555555;' : ''); }

  /* 창세기 52주 필사 교재(2026-12-07) — [장, 제목]. 저학년 · 고학년 교재는 제목 · 장이 같고 절 범위만 다르다 */
  var PILSA = [[1,"태초에 하나님이 천지를 창조하셨어요"],[1,"하나님이 하늘과 땅과 바다를 만드셨어요"],[1,"하나님이 해와 달과 별을 만드셨어요"],[1,"하나님이 물고기와 새를 만드셨어요"],[1,"하나님이 우리를 하나님의 형상으로 지으셨어요"],[2,"하나님이 일곱째 날에 안식하셨어요"],[2,"하나님이 사람에게 생기를 불어넣으셨어요"],[2,"하나님이 사람에게 돕는 배필을 주셨어요"],[3,"사람이 죄를 지어 타락했어요"],[3,"하나님이 구원자를 약속하셨어요"],[4,"가인과 아벨, 하나님께 드리는 예배"],[5,"하나님과 동행한 에녹"],[6,"노아가 하나님께 은혜를 입었어요"],[6,"하나님이 방주로 구원의 길을 주셨어요"],[7,"노아가 방주로 들어갔어요"],[8,"하나님이 노아를 기억하셨어요"],[9,"하나님은 무지개로 약속하셨어요"],[11,"바벨탑, 사람들이 흩어졌어요"],[12,"하나님이 아브람을 부르셨어요"],[13,"아브람이 롯에게 먼저 고르게 했어요"],[14,"멜기세덱이 아브람을 축복했어요"],[15,"하나님이 별처럼 많은 자손을 약속하셨어요"],[17,"하나님이 아브라함과 언약을 세우셨어요"],[18,"하나님께는 능하지 못한 일이 없어요"],[18,"아브라함이 소돔을 위해 기도했어요"],[19,"하나님이 롯을 구원하셨어요"],[21,"약속의 아들 이삭이 태어났어요"],[22,"여호와 이레, 하나님이 준비하셨어요"],[24,"하나님이 이삭의 길을 인도하셨어요"],[25,"에서가 장자의 명분을 팔았어요"],[26,"이삭이 우물을 양보했어요"],[27,"이삭이 야곱을 축복했어요"],[28,"절망 속에서 만난 하나님, 야곱의 사닥다리"],[28,"야곱이 벧엘에서 서원했어요"],[29,"야곱이 라헬을 위해 일했어요"],[31,"하나님이 야곱을 지켜 주셨어요"],[32,"야곱이 하나님과 씨름했어요"],[33,"야곱과 에서가 화해했어요"],[35,"하나님이 야곱을 이스라엘이라 부르셨어요"],[37,"요셉이 꿈을 꾸었어요"],[37,"요셉이 형들에게 팔렸어요"],[39,"하나님이 요셉과 함께하셨어요"],[39,"요셉이 유혹을 이겼어요"],[41,"하나님이 요셉에게 꿈을 풀게 하셨어요"],[41,"요셉이 애굽의 총리가 되었어요"],[42,"요셉이 형들을 다시 만났어요"],[43,"요셉이 베냐민을 보고 울었어요"],[44,"유다가 동생을 대신하겠다고 했어요"],[45,"요셉이 형들에게 자기를 알렸어요"],[45,"하나님이 요셉을 먼저 보내셨어요"],[46,"하나님이 야곱과 함께 애굽으로 가셨어요"],[50,"하나님은 선으로 바꾸셨어요"]];
  function pilsaName(n) { var x = PILSA[n - 1]; return x ? pad2(n) + '과 · 창세기 ' + x[0] + '장 · ' + x[1] : ''; }
  /* ── QT·필사 인증 올리기 + 내역 (어린이 본인 또는 보호자가 자녀 대신)
   * onChange: 업로드/삭제 후 호출 — 달란트 카드 새로고침용(자동 지급 반영) ── */
  function loadMyCerts(container, subjKey, subjName, onChange, opts) {
    if (!container || !subjKey) return;
    opts = opts || {};   // bare: 카드 틀 없이 · listEl: 인증 목록을 이 요소에(상세 보기 안)
    var fMonth = monthKey(todayStr());   // 인증 달력에 표시할 달 — 기본은 이번 달
    var note = null;                     // 다시 그린 뒤에도 보일 안내 [성공 여부, 글]
    var fDay = '';                       // 달력에서 고른 날짜('' = 그 달 전체)
    function draw() {
      // 다시 그리는 동안 카드 높이를 유지 — '불러오는 중…' 한 줄로 줄어들면 휴대폰 화면이 위로 튄다(2026-09-18)
      var keepH = container.offsetHeight; container.style.minHeight = keepH ? keepH + 'px' : '';
      container.innerHTML = opts.bare ? '<p class="qt-loading">불러오는 중…</p>' : '<div class="form-card" style="padding:16px 18px;"><p class="qt-loading">불러오는 중…</p></div>';
      Promise.all([
        brFetch('ss_submissions?select=*&member_key=eq.' + encodeURIComponent(subjKey) + '&order=sub_date.desc,id.desc&limit=300'),
        // 이번 주 미션(없으면 null) — SQL 미실행 등으로 RPC가 없으면 조용히 없는 것으로 처리
        brFetch('rpc/ss_current_mission', { method: 'POST', body: '{}' }).catch(function () { return null; }),
        // 진행 중인 연속 QT 미션(없으면 null, SQL 20261115_1800 미실행이면 조용히 없는 것으로)
        brFetch('rpc/ss_qt_streak_current', { method: 'POST', body: '{}' }).catch(function () { return null; }),
        // 이미 올린 필사 과(300건 제한과 따로)
        brFetch('ss_submissions?select=lesson&stype=eq.' + encodeURIComponent('필사') + '&lesson=not.is.null&member_key=eq.' + encodeURIComponent(subjKey) + '&limit=1000').catch(function () { return []; })
      ])
        .then(function (res) {
          var rows = res[0] || [];
          var mission = res[1] || null;
          var pilDone = {}; (res[3] || []).forEach(function (r) { if (r.lesson) pilDone[r.lesson] = 1; });
          var pilNext = 1; while (pilNext < 52 && pilDone[pilNext]) pilNext++;
          var streak = (res[2] && res[2].start_date && res[2].end_date) ? res[2] : null;
          var ym = monthKey(todayStr());
          var mQt = rows.filter(function (r) { return r.stype === 'QT' && monthKey(r.sub_date) === ym; }).length;
          var mPil = rows.filter(function (r) { return r.stype === '필사' && monthKey(r.sub_date) === ym; }).length;
          // QT는 하루 한 번 — 이미 올렸으면 버튼을 '완료'로 바꿔 헛걸음을 막는다. 필사는 제한 없음(2026-12-07), 달란트는 과마다 한 번
          var td = todayStr();
          function doneToday(t) { return rows.filter(function (r) { return r.stype === t && r.sub_date === td; }).length > 0; }
          // 이번 주 일요일 — 주일학교의 '한 주'는 주일에 시작(서버 ss_week_start와 같은 기준)
          var wsD = new Date(td + 'T00:00:00'); wsD.setDate(wsD.getDate() - wsD.getDay());
          var weekStart = wsD.getFullYear() + '-' + pad2(wsD.getMonth() + 1) + '-' + pad2(wsD.getDate());
          function doneThisWeek(t) { return rows.filter(function (r) { return r.stype === t && r.sub_date >= weekStart; }).length > 0; }
          var doneQt = doneToday('QT');
          // 필사로 세는 미션(by_pilsa)은 이번 주 필사 인증을, 그 밖은 이번 주 미션으로 올린 인증을 센다
          var msPil = !!(mission && mission.by_pilsa), msSeq = !!(mission && mission.consecutive);
          var msMine = mission ? rows.filter(function (r) { return msPil ? r.stype === '필사' && r.sub_date >= weekStart : r.stype === '미션' && String(r.mission_id) === String(mission.id); }) : [];
          // 여러 번 하는 미션(daily_days>0): n번(연속이면 이어서 n일) 채우면 성공 / 0: 주 1회 한 번에
          var msDaily = mission ? Math.max(0, Number(mission.daily_days) || 0) : 0;
          var msDoneToday = msMine.filter(function (r) { return r.sub_date === td; }).length > 0;
          var msGot = msDaily > 0 ? ssMsProgress(msMine, msDaily, msSeq, td) : msMine.length;
          var doneMission = !!(mission && (msDaily > 0 ? msGot >= msDaily : msGot > 0));
          // 미션 인증에 필요한 사진 장수(연속미션은 항상 하루 1장)
          var msCnt = msDaily > 0 ? 1 : (mission ? Math.min(5, Math.max(1, Number(mission.photo_count) || 1)) : 1);
          // 연속 QT 미션 — 기간의 날짜마다 QT 인증이 있는지(●), 지난 날인데 없으면 빠진 날
          var stDays = [], stDone = 0, stMissed = 0, stAmt = streak ? (Number(streak.amount) || 0) : 0;
          if (streak) {
            var sd = new Date(streak.start_date + 'T00:00:00'), ed = new Date(streak.end_date + 'T00:00:00');
            for (var guard = 0; sd <= ed && guard < 62; guard++, sd.setDate(sd.getDate() + 1)) {
              var sds = sd.getFullYear() + '-' + pad2(sd.getMonth() + 1) + '-' + pad2(sd.getDate());
              var sdone = rows.filter(function (r) { return r.stype === 'QT' && r.sub_date === sds; }).length > 0;
              if (sdone) stDone++; else if (sds < td) stMissed++;
              stDays.push({ d: sds, day: sd.getDate(), dow: '일월화수목금토'.charAt(sd.getDay()), done: sdone, missed: !sdone && sds < td, today: sds === td });
            }
          }
          var stAll = streak && stDays.length > 0 && stDone >= stDays.length;
          function mdLabel(s) { return Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10)); }
          var calParts = certCalendarHtml();   // { cal: 달력, list: 인증 목록 }
          container.innerHTML =
            (opts.bare ? '<div>' : '<div class="form-card" style="padding:16px 18px;">') +
            '<h3 style="margin:0 0 4px;font-size:1rem;color:var(--accent,#111111);">QT·필사·미션 인증</h3>' +
            '<p style="color:var(--ink-soft);font-size:.82rem;margin:0 0 12px;">QT는 <b>하루에 한 번</b>, 필사는 <b>몇 번이든</b> 올릴 수 있어요(필사 달란트는 새 과를 올릴 때마다). 올리면 <b style="color:#777673;">달란트가 자동 지급</b>되고, 홈 화면 <b>‘주일학교 성장기’</b> 섹션에 게시됩니다. 이번 달 QT <b>' + mQt + '회</b> · 필사 <b>' + mPil + '회</b></p>' +
            calParts.cal +   // 달력을 맨 위로(2026-08-25 요청) — 미션·버튼은 그 아래
            (mission ?
              '<div style="border:1px solid #D6D5D2;background:#FBFAF7;border-radius:2px;padding:12px 14px;margin-bottom:12px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<b style="font-size:.92rem;color:#61605D;">이번주 미션 · ' + esc(mission.title) + '</b>' +
              '<span style="display:flex;gap:5px;">' +
              (msDaily > 0 ? '<span style="font-size:.78rem;background:#fff;border:1px solid #D6D5D2;border-radius:999px;padding:2px 10px;color:#61605D;font-weight:700;">' + ssMsHow(msDaily, msPil, msSeq) + '</span>' : '') +
              (msDaily <= 0 && msCnt > 1 ? '<span style="font-size:.78rem;background:#fff;border:1px solid #D6D5D2;border-radius:999px;padding:2px 10px;color:#61605D;font-weight:700;">사진 ' + msCnt + '장</span>' : '') +
              '<span style="font-size:.78rem;background:#fff;border:1px solid #D6D5D2;border-radius:999px;padding:2px 10px;color:#777673;font-weight:700;">' + (msPil ? '추가 ' : '') + '달란트 ' + (Number(mission.amount) || 1) + '개</span></span></div>' +
              (mission.description ? '<div style="font-size:.82rem;color:#2D2C29;margin-top:5px;line-height:1.6;">' + esc(mission.description).replace(/\n/g, '<br>') + '</div>' : '') +
              // 여러 번 하는 미션 진행 — 도장(●=인증한 날)으로 며칠 채웠는지 보여준다
              (msDaily > 0 ?
                '<div style="display:flex;align-items:center;gap:6px;margin-top:9px;">' +
                Array.apply(null, Array(msDaily)).map(function (_, i) {
                  var done = i < msGot;
                  return '<span style="width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;' +
                    (done ? 'background:#777673;color:#fff;border:1px solid #777673;' : 'background:#fff;color:#9C9B98;border:1px dashed #D6D5D2;') + '">' +
                    (done ? '✓' : (i + 1)) + '</span>';
                }).join('') +
                '<span style="font-size:.8rem;color:#61605D;font-weight:700;margin-left:2px;">' + msGot + '/' + msDaily + (msSeq || !msPil ? '일' : '회') + '</span></div>' : '') +
              '<div style="margin-top:10px;">' +
              (doneMission ?
                '<button type="button" class="btn btn-line" disabled style="padding:7px 15px;color:#555555;border-color:#E1E0DD;background:#FCFBF8;">' + '✓ 이번 주 미션 완료!' + '</button>' :
                (msDaily > 0 && msDoneToday && (msSeq || !msPil) ?
                  '<button type="button" class="btn btn-line" disabled style="padding:7px 15px;color:#555555;border-color:#E1E0DD;background:#FCFBF8;">✓ 오늘 인증 완료 — 내일 또 올려요!</button>' :
                  '<button type="button" class="btn btn-solid" id="sscUpMs" style="padding:7px 15px;background:#777673;border-color:#777673;">' + (msPil ? '필사 인증 올리기' : msDaily > 0 ? '오늘의 미션 인증 올리기' : '미션 인증 올리기' + (msCnt > 1 ? ' (사진 ' + msCnt + '장)' : '')) + '</button>')) +
              (doneMission || msDaily > 0 || msCnt <= 1 ? '' : '<div style="font-size:.76rem;color:#61605D;margin-top:5px;">사진을 고르는 창에서 <b>' + msCnt + '장을 한 번에</b> 선택해 주세요.</div>') +
              (msDaily > 0 && !doneMission ? '<div style="font-size:.76rem;color:#61605D;margin-top:5px;">' +
                (msPil ? '아래에서 <b>필사한 과</b>를 고르고 올려 주세요. ' : '하루에 <b>1장만</b> 올릴 수 있어요. ') +
                (msSeq ? '<b>하루도 거르지 않고</b> ' + msDaily + '일을 채우면 ' : '이어서 하지 않아도 돼요. 토요일까지 ' + msDaily + (msPil ? '회를' : '일을') + ' 채우면 ') +
                '달란트 ' + (Number(mission.amount) || 1) + '개를 ' + (msPil ? '더' : '한 번에') + ' 받아요!</div>' : '') +
              '</div></div>' : '') +
            (streak ?
              '<div id="sscStreak" style="border:1px solid #D6D5D2;background:#FBFAF7;border-radius:2px;padding:12px 14px;margin-bottom:12px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<b style="font-size:.92rem;color:#61605D;">연속 QT 미션 · ' + mdLabel(streak.start_date) + '(' + stDays[0].dow + ') ~ ' + mdLabel(streak.end_date) + '(' + stDays[stDays.length - 1].dow + ')</b>' +
              '<span style="font-size:.78rem;background:#fff;border:1px solid #D6D5D2;border-radius:999px;padding:2px 10px;color:#777673;font-weight:700;">추가 달란트 ' + stAmt + '개</span></div>' +
              '<div style="display:flex;align-items:center;gap:6px;margin-top:9px;flex-wrap:wrap;">' +
              stDays.map(function (x) {
                return '<span title="' + x.d + '" style="width:30px;height:30px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;' +
                  (x.done ? 'background:#777673;color:#fff;border:1px solid #777673;'
                    : x.missed ? 'background:#F3F2EF;color:#B5B4B1;border:1px solid #E1E0DD;text-decoration:line-through;'
                      : 'background:#fff;color:#9C9B98;border:1px dashed ' + (x.today ? '#777673' : '#D6D5D2') + ';') + '">' +
                  (x.done ? '✓' : x.dow) + '</span>';
              }).join('') +
              '<span style="font-size:.8rem;color:#61605D;font-weight:700;margin-left:2px;">' + stDone + '/' + stDays.length + '일</span></div>' +
              '<div style="font-size:.8rem;color:#61605D;margin-top:7px;line-height:1.6;">' +
              (stAll ? stDays.length + '일을 모두 채웠어요. 추가 달란트 ' + stAmt + '개를 받았어요.'
                : stMissed > 0 ? '빠진 날이 있어 이번 추가 달란트는 받지 못해요. QT 인증은 계속 올릴 수 있어요.'
                  : mdLabel(streak.end_date) + '(' + stDays[stDays.length - 1].dow + ')까지 <b>하루도 빠지지 않고</b> QT 인증을 올리면 달란트 <b>' + stAmt + '개</b>를 더 받아요.' + (doneQt ? '' : ' 오늘 QT 인증을 올려 주세요.')) +
              '</div></div>' : '') +
            '<label style="display:block;font-size:.84rem;color:#333333;margin:0 0 8px"><b>필사한 과</b> <span style="color:#8A8A86">(고른 뒤 「필사 인증 올리기」)</span><br>' +
            '<select id="sscLesson" style="width:100%;max-width:420px;padding:7px 8px;margin-top:4px">' +
            PILSA.map(function (x, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === pilNext ? ' selected' : '') + '>' + (pilDone[i + 1] ? '✓ ' : '') + pilsaName(i + 1) + '</option>'; }).join('') + '</select></label>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">' +
            '<button type="button" class="btn ' + (doneQt ? 'btn-line' : 'btn-solid') + '" id="sscUpQt" style="padding:8px 16px;' + (doneQt ? 'color:#555555;border-color:#E1E0DD;background:#FCFBF8;' : '') + '">' + (doneQt ? '✓ 오늘 QT 인증 완료' : 'QT 인증 올리기') + '</button>' +
            '<button type="button" class="btn btn-solid" id="sscUpPil" style="padding:8px 16px;background:#555555;border-color:#555555;">필사 인증 올리기</button>' +
            '<input type="file" id="sscFile" accept="image/*" style="display:none;"></div>' +
            '<p class="fin-msg" id="sscMsg" style="margin:0 0 8px;"></p>' +
            (opts.listEl ? '' : calParts.list) +
            '</div>';
          if (opts.listEl) opts.listEl.innerHTML = calParts.list;
          container.style.minHeight = '';
          // ── 인증 달력 — 월별로 관리(◀ ▶ 이동), 인증한 날에 종류별 색 점,
          //    날짜를 누르면 그날 인증만 아래에, 목록은 스크롤 박스 안에(2026-08-25)
          //    달력(cal)과 목록(list)을 나눠 돌려준다 — 달력은 카드 맨 위, 목록은 맨 아래 ──
          function certCalendarHtml() {
            if (!rows.length) return { cal: '', list: '<p style="color:#A7A6A3;font-size:.86rem;">아직 올린 인증이 없습니다.</p>' };
            var mLabel = Number(fMonth.slice(0, 4)) + '년 ' + Number(fMonth.slice(5, 7)) + '월';
            var monthRows = rows.filter(function (r) { return monthKey(r.sub_date) === fMonth; });
            var byDay = {};
            monthRows.forEach(function (r) { (byDay[r.sub_date] = byDay[r.sub_date] || []).push(r.stype); });
            // 달력 격자
            var first = new Date(fMonth + '-01T00:00:00');
            var startDow = first.getDay();
            var days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
            var td = todayStr();
            var cells = '';
            for (var i = 0; i < startDow; i++) cells += '<div></div>';
            for (var d = 1; d <= days; d++) {
              var ds = fMonth + '-' + pad2(d);
              var types = byDay[ds] || [];
              var dots = [];
              ['QT', '필사', '미션'].forEach(function (t) {
                if (types.indexOf(t) >= 0) dots.push('<span style="width:6px;height:6px;border-radius:50%;background:' + TYPE_COLOR[t] + ';display:inline-block;"></span>');
              });
              var sel = fDay === ds, isToday = ds === td;
              cells += '<div class="ssc-day" data-d="' + ds + '" style="min-height:44px;border-radius:2px;padding:4px 2px 3px;text-align:center;' +
                (types.length ? 'cursor:pointer;background:#FDFCF9;' : 'color:#CDCCC9;') +
                (sel ? 'outline:2px solid var(--accent,#111111);background:#FBFAF7;' : '') +
                (isToday && !sel ? 'outline:1px dashed #C7C6C3;' : '') + '">' +
                '<div style="font-size:.78rem;' + (types.length ? 'font-weight:700;color:var(--accent,#111111);' : '') + '">' + d + '</div>' +
                '<div style="display:flex;gap:2px;justify-content:center;margin-top:3px;min-height:6px;">' + dots.join('') + '</div></div>';
            }
            var list = fDay ? monthRows.filter(function (r) { return r.sub_date === fDay; }) : monthRows;
            var calHtml = '<div style="border:1px solid #F7F6F3;border-radius:2px;padding:10px 12px;margin-bottom:10px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
              '<button type="button" class="btn btn-line" id="sscPrevM" style="padding:2px 11px;font-size:.82rem;">◀</button>' +
              '<b style="font-size:.9rem;color:var(--accent,#111111);">' + mLabel + ' <span style="font-weight:400;color:#898885;font-size:.78rem;">인증 ' + monthRows.length + '건</span></b>' +
              '<button type="button" class="btn btn-line" id="sscNextM" style="padding:2px 11px;font-size:.82rem;">▶</button></div>' +
              '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;font-size:.72rem;color:#A7A6A3;text-align:center;margin-bottom:3px;">' +
              ['일', '월', '화', '수', '목', '금', '토'].map(function (w, i) { return '<div style="' + (i === 0 ? 'color:#A33A2A;' : '') + '">' + w + '</div>'; }).join('') + '</div>' +
              '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;">' + cells + '</div>' +
              '<div style="display:flex;gap:10px;justify-content:center;margin-top:8px;font-size:.72rem;color:#898885;">' +
              ['QT', '필사', '미션'].map(function (t) { return '<span><span style="width:6px;height:6px;border-radius:50%;background:' + TYPE_COLOR[t] + ';display:inline-block;margin-right:3px;"></span>' + t + '</span>'; }).join('') + '</div></div>';
            var listHtml = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
              '<b style="font-size:.84rem;color:var(--accent,#111111);">' + (fDay ? Number(fDay.slice(8, 10)) + '일 인증 (' + list.length + '건)' : mLabel + ' 인증 (' + list.length + '건)') + '</b>' +
              (fDay ? '<button type="button" class="btn btn-line" id="sscAllDays" style="padding:2px 10px;font-size:.74rem;">이 달 전체 보기</button>' : '') + '</div>' +
              (list.length ?
                '<div style="max-height:380px;overflow:auto;padding-right:2px;">' +
                list.map(function (r) {
                  var likes = (r.liked_by || []).length;
                  return '<div style="display:flex;gap:10px;align-items:center;border:1px solid #F7F6F3;border-radius:2px;padding:8px 10px;margin-bottom:8px;">' +
                    certThumb(r, 56) +
                    '<div style="flex:1;min-width:0;">' +
                    '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">' + certPill(r.stype, r.lesson) + '<span style="font-size:.8rem;color:#898885;">' + esc(r.sub_date) + '</span></div>' +
                    '<div style="font-size:.8rem;margin-top:3px;">' +
                    (likes ? '<span style="color:#555555;">좋아요 ' + likes + '</span> ' : '') +
                    (r.confirmed_by ? '<span style="color:#555555;font-weight:700;">✓ ' + esc(r.confirmed_by) + ' 선생님 확인</span>' : '<span style="color:#A7A6A3;">확인 대기중</span>') +
                    '</div></div>' +
                    '<button type="button" class="btn btn-line ssc-del" data-id="' + r.id + '" style="padding:2px 8px;font-size:.72rem;color:#A33A2A;">삭제</button></div>';
                }).join('') + '</div>' :
                '<p style="color:#A7A6A3;font-size:.84rem;">이 달에는 올린 인증이 없어요.</p>');
            return { cal: calHtml, list: listHtml };
          }
          function shiftMonth(delta) {
            var d = new Date(fMonth + '-01T00:00:00');
            d.setMonth(d.getMonth() + delta);
            fMonth = d.getFullYear() + '-' + pad2(d.getMonth() + 1);
            fDay = '';
            draw();
          }
          var pm = container.querySelector('#sscPrevM'); if (pm) pm.onclick = function () { shiftMonth(-1); };
          var nm = container.querySelector('#sscNextM'); if (nm) nm.onclick = function () { shiftMonth(1); };
          var ad = (opts.listEl || container).querySelector('#sscAllDays'); if (ad) ad.onclick = function () { fDay = ''; draw(); };
          Array.prototype.forEach.call(container.querySelectorAll('.ssc-day'), function (c) {
            c.onclick = function () {
              var ds = c.dataset.d;
              if (!rows.filter(function (r) { return r.sub_date === ds; }).length) return; // 인증 없는 날은 무시
              fDay = (fDay === ds) ? '' : ds;
              draw();
            };
          });
          var msg = container.querySelector('#sscMsg');
          function flash(ok, t) { msg.style.color = ok ? 'green' : '#A33A2A'; msg.textContent = t; }
          if (note) { flash(note[0], note[1]); note = null; }
          var fileInp = container.querySelector('#sscFile'), curType = 'QT';
          // QT 하루 1회 / 미션 주 1회(필사는 제한 없음) — 이미 올렸으면 사진 고르는 창을 열지 않는다(서버도 트리거로 한 번 더 막는다)
          function pick(t) {
            var done = (t === '미션') ? (doneMission || (msDaily > 0 && msDoneToday)) : (t === '필사') ? false : doneToday(t);
            if (done) {
              flash(false, t === '미션'
                ? (msDaily > 0
                  ? (doneMission
                    ? '이번 주 미션을 모두 인증했어요. 미션 성공!'
                    : '오늘 미션 인증은 이미 올렸어요. 이 미션은 하루에 1장만 올릴 수 있어요. 내일 또 올려 주세요!')
                  : '이번 주 미션 인증은 이미 올렸어요. 미션은 한 주에 한 번만 올릴 수 있어요.')
                : '오늘 ' + t + ' 인증은 이미 올렸어요. 하루에 한 번만 올릴 수 있어요. 바꾸시려면 아래 목록에서 오늘 것을 삭제한 뒤 다시 올려 주세요.');
              return;
            }
            curType = t;
            fileInp.multiple = (t === '미션' && msCnt > 1);   // 미션은 정해진 장수만큼 한 번에 선택
            fileInp.click();
          }
          container.querySelector('#sscUpQt').onclick = function () { pick('QT'); };
          container.querySelector('#sscUpPil').onclick = function () { pick('필사'); };
          var msBtn = container.querySelector('#sscUpMs');
          if (msBtn) msBtn.onclick = function () { pick(msPil ? '필사' : '미션'); };
          fileInp.onchange = function () {
            var files = Array.prototype.slice.call(fileInp.files || []); fileInp.value = '';
            if (!files.length) return;
            var need = (curType === '미션') ? msCnt : 1;
            if (need === 1) files = files.slice(0, 1);
            else if (files.length !== need) {
              flash(false, '이번 미션은 사진 ' + need + '장을 함께 올려야 해요. 사진을 고르는 창에서 ' + need + '장을 한 번에 선택해 주세요. (지금 ' + files.length + '장 선택됨)');
              return;
            }
            for (var i = 0; i < files.length; i++) {
              if (!/^image\//.test(files[i].type)) { flash(false, '이미지 파일만 올릴 수 있어요.'); return; }
            }
            if (!(window.ChurchUpload && ChurchUpload.isReady())) { flash(false, '업로드 서버가 설정되지 않았습니다.'); return; }
            flash(true, ''); msg.style.color = '#898885';
            msg.textContent = curType + ' 인증샷 올리는 중…' + (files.length > 1 ? ' (0/' + files.length + ')' : '');
            var ups = [];                              // 올라간 사진 [{url,key}] — 실패 시 정리용
            var chain = Promise.resolve();
            files.forEach(function (f) {
              chain = chain.then(function () {
                return ChurchUpload.upload(f, { folder: 'ss-cert' }).then(function (up) {
                  ups.push({ url: up.url, key: up.key || '' });
                  if (files.length > 1) msg.textContent = curType + ' 인증샷 올리는 중… (' + ups.length + '/' + files.length + ')';
                });
              });
            });
            chain.then(function () {
              var body = { member_key: subjKey, child_name: subjName || '', stype: curType, photo_url: ups[0].url, photo_key: ups[0].key };
              if (ups.length > 1) body.photos = ups;   // 여러 장일 때만(1장은 기존 칼럼 그대로)
              if (curType === '미션' && mission) body.mission_id = mission.id;
              var lessonEl = container.querySelector('#sscLesson');
              if (curType === '필사' && lessonEl) body.lesson = Number(lessonEl.value);
              return brFetch('ss_submissions', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
            }).then(function () {
              if (curType === '미션' && msDaily > 0) {
                var got = ssMsProgress(msMine.concat([{ sub_date: td }]), msDaily, msSeq, td);   // 이번 것 포함
                flash(true, got >= msDaily
                  ? '✓ 이번 주 미션 완료! 달란트 ' + (Number(mission.amount) || 1) + '개 지급 + 성장기 게시 완료'
                  : '✓ 오늘 미션 인증 완료! (' + got + '/' + msDaily + '일) ' + msDaily + '일을 다 채우면 달란트를 한 번에 받아요.');
              } else if (curType === 'QT' && streak && stMissed === 0 && !doneQt) {
                // 연속 QT 미션 진행 중 — 이번 것으로 며칠째인지, 다 채웠으면 추가 달란트 안내
                var sGot = stDone + 1;
                flash(true, sGot >= stDays.length
                  ? '✓ QT 인증이 올라갔어요! 연속 QT 미션 ' + stDays.length + '일 완료 — 추가 달란트 ' + stAmt + '개 지급'
                  : '✓ QT 인증이 올라갔어요! 달란트 지급 + 성장기 게시 완료 · 연속 QT 미션 ' + sGot + '/' + stDays.length + '일');
              } else {
                var lessonNow = container.querySelector('#sscLesson');
                // 필사로 세는 미션이면 이번 것까지 몇 번째인지 함께 알린다
                var pGot = curType === '필사' && msPil && !doneMission ? ssMsProgress(msMine.concat([{ sub_date: td, lesson: lessonNow && Number(lessonNow.value) }]), msDaily, msSeq, td) : 0;
                var pTxt = !pGot ? '' : pGot >= msDaily ? ' · 이번 주 미션 완료 — 추가 달란트 ' + (Number(mission.amount) || 1) + '개 지급' : ' · 이번 주 미션 ' + pGot + '/' + msDaily + (msSeq ? '일' : '회');
                flash(true, (curType === '필사' && lessonNow && pilDone[lessonNow.value] ? '✓ 필사 인증이 올라갔어요! 성장기 게시 완료 (이 과 달란트는 이미 받았어요)' : '✓ ' + curType + ' 인증이 올라갔어요! 달란트 지급 + 성장기 게시 완료') + pTxt);
              }
              note = [true, msg.textContent]; draw(); if (onChange) onChange();
            })
              .catch(function (e) {
                // 기록 저장에 실패하면 이미 올라간 사진 파일은 지워 둔다
                if (window.ChurchUpload) ups.forEach(function (u) { if (u.key) ChurchUpload.remove(u.key); });
                var m = (e && e.message) || '';
                try { var j = JSON.parse(m); if (j && j.message) m = j.message; } catch (x) { }
                flash(false, /이미 올렸/.test(m) ? m : ('올리기 실패: ' + m));
                note = [false, msg.textContent]; draw();
              });
          };
          Array.prototype.forEach.call((opts.listEl || container).querySelectorAll('.ssc-del'), function (b) {
            var r = rows.filter(function (x) { return String(x.id) === b.dataset.id; })[0];
            b.onclick = function () {
              if (!confirm('이 인증을 삭제할까요?')) return;
              brFetch('ss_submissions?id=eq.' + b.dataset.id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
                .then(function () { certRemoveFiles(r); draw(); if (onChange) onChange(); })
                .catch(function (e) { flash(false, '삭제 실패: ' + e.message); });
            };
          });
        })
        .catch(function () { container.innerHTML = ''; container.style.minHeight = ''; });
    }
    draw();
  }

  /* ================= 자녀들의 교회생활 (보호자) =================
   * 같은 세대의 어린이(ss_my_children)가 있으면 '나의 교회생활' 아래에 따로 묶어 보인다(2026-09-29).
   * 상세 보기 전에는 인증 달력·미션·올리기 단추, 출석 그래프, 달란트 그래프만 —
   * 상세 보기를 열면 인증 목록·출석 숫자·예배별 날짜·달란트 표·헌금 표.
   * 자녀가 둘 이상이면 맨 앞 자녀가 자동 선택되고 '맨 앞으로' 로 순서를 바꾼다
   * (서버 gyojeok.ss_sort — supabase/20260918_0100_ss_child_order.sql — 어느 기기에서나 같다). */
  function loadKids(me) {
    var box = document.getElementById('kidsDash'); if (!box) return;
    brFetch('rpc/ss_my_children', { method: 'POST', body: '{}' }).catch(function () { return []; }).then(function (kids) {
      kids = kids || [];
      if (!kids.length) {
        // 자녀가 0명 — 교적상 자녀는 있는데 주일학교와 연결이 안 됐을 수 있으므로 무엇이 빠졌는지 안내(2026-08-26)
        ssContext().then(function (ctx) {
          if (isSsStudent(ctx) || ctx.isTeacher) return;
          var fam = document.getElementById('familyTree'); if (!fam) return;
          var hint = document.createElement('div'); hint.style.marginBottom = '22px';
          fam.parentNode.insertBefore(hint, fam.nextSibling);
          ssGuardianHint(hint, me);
        });
        return;
      }
      box.innerHTML = '<div id="kidsBody"></div>';
      dashTabAdd('kids', '자녀의 신앙생활');
      renderKids(box.querySelector('#kidsBody'), me, kids);
    });
  }
  function renderKids(el, me, kids) {
    var cur = 0;
    function draw() {
      var c = kids[cur];
      el.innerHTML =
        (kids.length > 1 ?
          '<div class="form-card" style="padding:12px 18px;margin-bottom:14px;">' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' + kids.map(function (k, i) {
            var on = i === cur;
            return '<button type="button" class="ssg-kid" data-i="' + i + '" style="border:1px solid ' + (on ? 'var(--accent,#111111)' : '#D9D8D5') + ';background:' + (on ? 'var(--accent,#111111)' : '#fff') + ';color:' + (on ? '#fff' : 'var(--accent,#111111)') + ';border-radius:0;padding:5px 14px;font:inherit;font-size:.84rem;cursor:pointer;">' + esc(k.name) + '</button>';
          }).join('') +
          // 고른 아이가 맨 앞이 아닐 때만 — 누르면 서버에 저장되어 다음부터 이 아이가 먼저 선택된다
          (cur > 0 ? '<button type="button" class="btn btn-line" id="ssgFront" title="이 아이를 맨 앞에 두면 들어올 때 자동으로 선택됩니다" style="padding:4px 11px;font-size:.76rem;margin-left:auto;">◀ ' + esc(c.name) + ' 맨 앞으로</button>' : '') +
          '</div>' +
          '<p id="ssgMsg" style="font-size:.74rem;color:#A7A6A3;margin:6px 0 0;">맨 앞 아이가 들어올 때 자동으로 선택돼요. 인증샷을 자주 대신 올리는 아이를 맨 앞에 두세요.</p></div>' : '') +
        '<div class="form-card" style="padding:16px 18px;">' +
        '<h3 style="margin:0 0 2px;font-size:1.05rem;color:var(--accent,#111111);">' + esc(c.name) + '</h3>' +
        '<p style="color:var(--ink-soft);font-size:.82rem;margin:0 0 6px;">보호자 화면입니다. 인증샷을 대신 올리고 출석·달란트를 한눈에 봅니다. 자세한 기록과 헌금은 아래 <b>상세 보기</b>에 있습니다.</p>' +
        '<div id="kidBlock"></div></div>';
      Array.prototype.forEach.call(el.querySelectorAll('.ssg-kid'), function (b) {
        b.onclick = function () { cur = Number(b.dataset.i); draw(); };
      });
      var fb = el.querySelector('#ssgFront');
      if (fb) fb.onclick = function () {
        if (fb.disabled) return;
        var next = [c].concat(kids.filter(function (k) { return k !== c; }));
        fb.disabled = true; fb.textContent = '저장 중…';
        brFetch('rpc/ss_set_child_order', { method: 'POST', body: JSON.stringify({ p_keys: next.map(function (k) { return k.member_key; }) }) })
          .then(function () { kids = next; cur = 0; draw(); })
          .catch(function (e) {
            var m = (e && e.message) || '';
            try { var j = JSON.parse(m); if (j && j.message) m = j.message; } catch (x) { }
            var mg = el.querySelector('#ssgMsg');
            if (mg) {
              mg.style.color = '#A33A2A';
              // RPC 자체가 없으면(마이그레이션 미실행) PostgREST가 PGRST202 를 돌려준다
              mg.textContent = /PGRST202|Could not find the function/.test(m)
                ? '순서 저장 기능이 아직 서버에 준비되지 않았습니다. 교회 사무실에 알려 주세요.'
                : '순서 저장 실패: ' + m;
            }
            fb.disabled = false; fb.textContent = '◀ ' + c.name + ' 맨 앞으로';
          });
      };
      renderKidBlock(el.querySelector('#kidBlock'), c, { self: false });
    }
    draw();
  }
  /* 한 아이의 묶음 — 인증(달력·미션·올리기) → 출석 그래프 → 달란트 그래프 → 상세 보기(인증 목록·출석 숫자·달란트 표·헌금)
   * opts.self: 학생 본인 계정(헌금은 위 '헌금' 카드에 있으므로 뺀다) */
  var ssGameP = null;   // 말씀 게임이 열렸는지 — 화면에서 한 번만 묻는다
  function renderKidBlock(el, kid, opts) {
    opts = opts || {};
    var sec = function (title, note) {
      return '<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;border-top:1px solid #E6E5E1;padding-top:12px;margin-top:12px"><b style="font-size:.95rem;color:var(--accent,#111111)">' + title + '</b>' +
        (note ? '<span style="font-size:.76rem;color:#8A8A86">' + note + '</span>' : '');
    };
    var sub = function (t) { return '<b style="font-size:.86rem;color:var(--accent,#111111);display:block;margin:14px 0 4px">' + t + '</b>'; };
    el.innerHTML =
      '<div id="kbGame"></div>' +
      '<div id="kbCerts"></div>' +
      '<div id="kbPil"></div>' +
      '<div id="kbAtt">' + sec('올해 출석', '1월부터') + '</div><p class="qt-loading" style="margin:6px 0">불러오는 중…</p></div>' +
      '<div id="kbTal"></div>' +
      '<details id="kbDetails" style="margin-top:14px;border-top:1px solid #E6E5E1;padding-top:10px">' +
      '<summary style="cursor:pointer;font-size:.9rem;color:var(--accent,#111111);font-weight:700">상세 보기 — 인증 목록 · 출석 횟수 · 달란트 기록' + (opts.self ? '' : ' · 헌금') + '</summary>' +
      '<div style="margin-top:2px">' +
      sub('인증 목록') + '<div id="kbCertList"></div>' +
      sub('출석 횟수 · 날짜') + '<div id="kbAttDetail"></div>' +
      sub('달란트 기록') + '<div id="kbTalTable"></div>' +
      (opts.self ? '' : sub('헌금') + '<div id="kbOff"></div>') +
      '</div></details>';
    // 말씀 게임 — 정회원에게 열렸을 때만(관리자는 열기 전에도)
    ssGameP = ssGameP || brFetch('rpc/ss_game_home', { method: 'POST', body: '{}' }).catch(function () { return null; });
    ssGameP.then(function (g) {
      var gb = el.querySelector('#kbGame');
      if (gb && g && (g.open || g.admin)) gb.innerHTML = '<a href="ss-game.html" style="display:flex;align-items:center;gap:12px;margin:10px 0 12px;padding:8px 14px;border:1px solid #E0D9C4;background:#FFF6DC;color:#333230;text-decoration:none">' +
        '<img src="images/ssgame/d_cheer.webp?v=1" alt="" style="width:44px;height:44px;object-fit:contain;flex:none"><span style="flex:1;min-width:0"><b style="display:block;font-size:.95rem">말씀 게임</b><span style="font-size:.78rem;color:#6C6B68">' +
        (g.open ? '한 주에 ' + (Number(g.week_max) || 10) + '달란트까지 받을 수 있어요' : '아직 관리자에게만 보입니다') + '</span></span><b style="font-size:.86rem;white-space:nowrap">하러 가기 ›</b></a>';
    });
    var yr = todayStr().slice(0, 4);
    function loadKidTalents() {
      brFetch('ss_talents?select=amount,reason,talent_date,created_by&member_key=eq.' + encodeURIComponent(kid.member_key) + '&order=talent_date.desc,id.desc&limit=500').then(function (rows) {
        rows = rows || [];
        var total = rows.reduce(function (x, r) { return x + (Number(r.amount) || 0); }, 0);
        el.querySelector('#kbTal').innerHTML = sec('달란트') + '<a href="talent-market.html" style="font-size:.82rem;text-decoration:underline;text-underline-offset:3px">달란트 마켓</a>' +
          '<span style="margin-left:auto;white-space:nowrap"><span style="font-size:.78rem;color:#8A8A86">모은 달란트 </span><span style="font-size:1.5rem;font-weight:800;color:#777673">' + won(total) + '</span></span></div>' +
          talentGraph(rows);
        el.querySelector('#kbTalTable').innerHTML = talentTable(rows);
      }).catch(function () { el.querySelector('#kbTal').innerHTML = ''; });
    }
    // 필사 진행(2026-12-07 담임목사: "개인의 필사 진행 상황을 대시보드에서 (자녀) 알 수 있도록") — 본인 · 보호자 같은 화면
    function loadKidPilsa() {
      brFetch('ss_submissions?select=sub_date,lesson&stype=eq.' + encodeURIComponent('필사') + '&member_key=eq.' + encodeURIComponent(kid.member_key) + '&order=sub_date.desc,id.desc&limit=1000').then(function (rows) {
        el.querySelector('#kbPil').innerHTML = sec('필사 진행', '창세기 52과') + pilsaProgress(rows || []);
      }).catch(function () { el.querySelector('#kbPil').innerHTML = ''; });
    }
    // 인증 — 목록은 상세 보기 안(kbCertList)에. 올리거나 지우면 달란트가 자동으로 바뀌므로 달란트도 다시 읽는다
    loadMyCerts(el.querySelector('#kbCerts'), kid.member_key, kid.name, function () { loadKidTalents(); loadKidPilsa(); }, { bare: true, listEl: el.querySelector('#kbCertList') });
    // 출석 — 부모·교사·어린이가 같은 숫자를 본다(attendance 표 + 올해 주일학교가 모인 날)
    Promise.all([
      brFetch('attendance?select=att_date,service,late&member_key=eq.' + encodeURIComponent(kid.member_key) + '&service=eq.' + encodeURIComponent('주일학교') + '&att_date=gte.' + yr + '-01-01&order=att_date.asc&limit=500'),
      brFetch('rpc/attendance_ss_days', { method: 'POST', body: JSON.stringify({ p_year: Number(yr) }) }).catch(function () { return []; })
    ]).then(function (res) {
      var rows = res[0] || [], ssDays = (res[1] || []).map(function (d) { return typeof d === 'string' ? d : (d.attendance_ss_days || ''); }).filter(Boolean);
      var st = attChildStats(rows, ssDays);
      el.querySelector('#kbAtt').innerHTML = sec('올해 출석', '1월부터') + attRateHead(st) + '</div>' + attGraph(st, true, '주일');
      el.querySelector('#kbAttDetail').innerHTML = st.days.length ? attNumbers(st) + attDetail(rows) : '<p style="color:#A7A6A3;font-size:.84rem;margin:0">아직 출석 기록이 없어요.</p>';
    }).catch(function () { el.querySelector('#kbAtt').innerHTML = sec('올해 출석') + '</div><p style="color:#A7A6A3;font-size:.84rem;margin:6px 0 0">출석을 읽지 못했습니다.</p>'; });
    loadKidTalents();
    loadKidPilsa();
    // 헌금 — 상세 보기를 처음 열 때 한 번만 읽는다
    var det = el.querySelector('#kbDetails'), offEl = el.querySelector('#kbOff');
    if (det && offEl) det.addEventListener('toggle', function () {
      if (det.open && !offEl.getAttribute('data-done')) { offEl.setAttribute('data-done', '1'); ssGuardianOfferings(offEl, kid); }
    });
  }
  /* 필사 진행 — 창세기 52과 중 몇 과를 했는지(칸 52개). sec() 의 머리 줄을 이어서 닫는다 */
  function pilsaProgress(all) {
    var today = todayStr();
    var wd = new Date(today + 'T00:00:00'); wd.setDate(wd.getDate() - wd.getDay());
    var week = wd.getFullYear() + '-' + pad2(wd.getMonth() + 1) + '-' + pad2(wd.getDate());
    var done = {}, free = 0, last = '', wk = 0;
    all.forEach(function (r) {
      var s = String(r.sub_date);
      if (r.lesson) done[r.lesson] = done[r.lesson] && done[r.lesson] < s ? done[r.lesson] : s; else free++;
      if (s > last) last = s;
      if (s >= week) wk++;
    });
    var n = Object.keys(done).length, next = 1; while (next <= 52 && done[next]) next++;
    var md = function (s) { return Number(s.slice(5, 7)) + '월 ' + Number(s.slice(8, 10)) + '일'; };
    var head = '<span style="margin-left:auto;white-space:nowrap"><span style="font-size:1.5rem;font-weight:800;color:#555555">' + n + '</span><span style="font-size:.9rem;color:#8A8A86"> / 52과</span></span></div>';
    var bar = '<div style="height:10px;background:#EEEDEA;border-radius:5px;overflow:hidden;margin:8px 0"><div style="height:100%;width:' + Math.round(n / 52 * 100) + '%;background:#555555"></div></div>';
    var grid = '<div id="pilGrid" style="display:grid;grid-template-columns:repeat(13,1fr);gap:3px">' + PILSA.map(function (x, i) {
      var d = done[i + 1];
      return '<span title="' + esc(pilsaName(i + 1)) + (d ? ' — ' + md(d) : '') + '" style="text-align:center;font-size:.68rem;line-height:22px;border-radius:2px;' +
        (d ? 'background:#555555;color:#fff;font-weight:700' : 'background:#fff;color:#A7A6A3;border:1px solid #E6E5E1') + '">' + (i + 1) + '</span>';
    }).join('') + '</div>';
    var line = '<div id="pilLine" style="font-size:.86rem;color:#333333;margin:8px 0 0;line-height:1.8">' +
      (next <= 52 ? '다음 — <b>' + esc(pilsaName(next)) + '</b><br>' : '<b>52과를 모두 마쳤어요!</b><br>') +
      '이번 주 <b>' + wk + '번</b>' + (last ? ' · 마지막 <b>' + md(last) + '</b>' : ' · 아직 올린 필사가 없어요') +
      (free ? ' <span style="color:#8A8A86">· 과를 적지 않은 예전 필사 ' + free + '번</span>' : '') + '</div>';
    return head + bar + grid + line;
  }
  /* 달란트 월별 그래프 — 올해 1월부터 달마다 받은 달란트 합 */
  function talentGraph(rows) {
    var today = todayStr(), yr = today.slice(0, 4);
    var per = monthRange(yr + '-01', today.slice(0, 7)).map(function (ym) {
      var sum = 0, n = 0;
      rows.forEach(function (r) { if (String(r.talent_date).slice(0, 7) === ym) { sum += Number(r.amount) || 0; n++; } });
      return { ym: ym, sum: sum, n: n };
    });
    if (!per.some(function (x) { return x.n; })) return '<div style="font-size:.82rem;color:#8A8A86;margin-top:4px">올해 받은 달란트가 없습니다.</div>';
    var max = Math.max(1, Math.max.apply(null, per.map(function (x) { return x.sum; }))), unit = CH_H / max;
    var cur = per[per.length - 1];
    return monthColumns(per.map(function (x) {
      var mon = (+x.ym.slice(5, 7)) + '월';
      return { label: mon, tip: x.ym.slice(0, 4) + '년 ' + mon + (x.n ? ': ' + x.n + '번, 달란트 ' + won(x.sum) : ': 기록 없음'),
        segs: x.sum > 0 ? [{ h: x.sum * unit, color: '#111111' }] : [],
        text: x.n ? (x.sum > 0 ? '+' : '') + won(x.sum) : '–', textStyle: x.n ? 'font-weight:700;color:#61605D' : '' };
    })) + '<div style="font-size:.72rem;color:#8A8A86;margin-top:4px"><span style="display:inline-block;width:9px;height:9px;background:#111111;border-radius:2px;vertical-align:middle"></span> 달마다 받은 달란트 · 이번 달 <b style="color:#61605D">' + (cur.sum > 0 ? '+' : '') + won(cur.sum) + '</b></div>';
  }
  function talentTable(rows) {
    if (!rows.length) return '<p style="color:#A7A6A3;font-size:.84rem;margin:0">아직 받은 달란트가 없어요.</p>';
    return '<div style="overflow:auto;max-height:260px;"><table class="board-table" style="width:100%;border-collapse:collapse;font-size:.86rem;">' +
      '<thead><tr style="background:#FDFCF9;"><th style="text-align:left;padding:6px 8px;">날짜</th><th style="text-align:left;padding:6px 8px;">내용</th><th style="text-align:right;padding:6px 8px;">달란트</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var a = Number(r.amount) || 0;
        return '<tr><td style="padding:5px 8px;white-space:nowrap;">' + esc(r.talent_date) + '</td><td style="padding:5px 8px;">' + esc(r.reason || '') + '</td><td style="padding:5px 8px;text-align:right;font-weight:700;color:' + (a < 0 ? '#A33A2A' : '#111111') + ';">' + (a > 0 ? '+' : '') + won(a) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  /* 자녀 헌금 표(상세 보기 안) — 보호자(같은 세대)만 RPC 가 돌려준다 */
  function ssGuardianOfferings(container, child) {
    if (!container) return;
    container.innerHTML = '<p class="qt-loading" style="margin:0">불러오는 중…</p>';
    brFetch('rpc/ss_child_offerings', { method: 'POST', body: JSON.stringify({ p_key: child.member_key }) })
      .then(function (rows) {
        rows = rows || [];
        var total = rows.reduce(function (x, o) { return x + (Number(o.amount) || 0); }, 0);
        container.innerHTML = rows.length ?
          '<div style="font-size:.84rem;color:#333333;margin:0 0 6px">합계 <b>' + won(total) + '원</b></div>' +
          '<div style="overflow:auto;max-height:260px;"><table class="board-table" style="width:100%;border-collapse:collapse;font-size:.86rem;">' +
          '<thead><tr style="background:#FDFCF9;"><th style="text-align:left;padding:6px 8px;">일자</th><th style="text-align:left;padding:6px 8px;">항목</th><th style="text-align:right;padding:6px 8px;">금액</th></tr></thead><tbody>' +
          rows.map(function (o) {
            return '<tr><td style="padding:5px 8px;white-space:nowrap;">' + esc(String(o.date || '').slice(0, 10)) + '</td><td style="padding:5px 8px;">' + esc(o.account || '') + (o.service ? ' <span style="color:#A7A6A3;font-size:.76rem;">· ' + esc(o.service) + '</span>' : '') + '</td><td style="padding:5px 8px;text-align:right;font-variant-numeric:tabular-nums;">' + won(o.amount) + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p style="color:var(--ink-soft);font-size:.78rem;margin:8px 0 0;">세대주와 배우자에게만 표시됩니다.</p>' :
          '<p style="color:#A7A6A3;font-size:.84rem;margin:0">조회된 헌금 내역이 없습니다.</p>';
      }).catch(function () { container.innerHTML = '<p style="color:#A7A6A3;font-size:.84rem;margin:0">헌금을 읽지 못했습니다.</p>'; });
  }

  /* ── 교사단: QT·필사 인증 관리(좋아요·확인·기록)
   * · 목록은 주(일요일 시작) 단위로 묶고 '이번 주'를 항상 맨 위에 둔다(비어 있어도).
   *   지난 주 이전은 접어 두고 버튼으로 펼친다 — '미확인만'으로 볼 때 지난달 것이
   *   맨 위에 올라오던 문제(2026-09-18 요청).
   * · ✔ 확인·삭제 뒤에는 서버를 다시 읽지 않고 가진 목록으로만 다시 그리고
   *   스크롤 위치를 그대로 둔다 — 휴대폰에서 화면이 위로 튀지 않게. ── */
  function loadSsCerts(el, ctx, me) {
    var box = el.querySelector('#ssCertsBox'); if (!box) return;
    var fType = 'all', fPending = false, fChild = '', showOld = false, rows = [];
    var myName = me.memberName || '관리자';
    function weekLabel(ws) {   // '2026-09-13' → '9/13~9/19'
      var a = new Date(ws + 'T00:00:00'), b = new Date(a.getTime()); b.setDate(b.getDate() + 6);
      return (a.getMonth() + 1) + '/' + a.getDate() + '~' + (b.getMonth() + 1) + '/' + b.getDate();
    }
    function draw(keepScroll) {
      brFetch('ss_submissions?select=*&order=sub_date.desc,id.desc&limit=300')
        .then(function (rs) { rows = rs || []; render(keepScroll); })
        .catch(function () { box.innerHTML = ''; });
    }
    function render(keepScroll) {
      var sc = box.querySelector('#ssctList'), scTop = (keepScroll && sc) ? sc.scrollTop : 0;
      var childNames = [];
      rows.forEach(function (r) { var n = r.child_name || ''; if (n && childNames.indexOf(n) < 0) childNames.push(n); });
      childNames.sort(function (a, b) { return a.localeCompare(b, 'ko'); });
      var list = rows.filter(function (r) {
        if (fType !== 'all' && r.stype !== fType) return false;
        if (fPending && r.confirmed_by) return false;
        if (fChild && r.child_name !== fChild) return false;
        return true;
      });
      var pending = rows.filter(function (r) { return !r.confirmed_by; }).length;
      // 주 단위 묶기 — 이번 주(항상 맨 위) → 지난 주 → 그 이전(접힘)
      var thisWs = ssWeekSunday(todayStr());
      var lw = new Date(thisWs + 'T00:00:00'); lw.setDate(lw.getDate() - 7);
      var lastWs = lw.getFullYear() + '-' + pad2(lw.getMonth() + 1) + '-' + pad2(lw.getDate());
      var groups = [], byWs = {};
      list.forEach(function (r) {
        var ws = ssWeekSunday(r.sub_date) || '0000-00-00';
        if (!byWs[ws]) { byWs[ws] = { ws: ws, rows: [] }; groups.push(byWs[ws]); }
        byWs[ws].rows.push(r);
      });
      if (!byWs[thisWs]) groups.push({ ws: thisWs, rows: [] });   // 이번 주는 비어 있어도 맨 위에
      groups.sort(function (a, b) { return a.ws < b.ws ? 1 : (a.ws > b.ws ? -1 : 0); });   // 최신 주 먼저
      var recent = groups.filter(function (g) { return g.ws >= lastWs; });
      var older = groups.filter(function (g) { return g.ws < lastWs; });
      var olderCnt = older.reduce(function (s, g) { return s + g.rows.length; }, 0);
      function rowHtml(r) {
        var likes = r.liked_by || [];
        var iLiked = likes.indexOf(myName) >= 0;
        return '<div style="display:flex;gap:10px;align-items:center;border:1px solid ' + (r.confirmed_by ? '#d7ead9' : '#F7F6F3') + ';background:' + (r.confirmed_by ? '#FCFBF8' : '#fff') + ';border-radius:2px;padding:8px 10px;margin-bottom:8px;">' +
          certThumb(r, 56) +
          '<div style="flex:1;min-width:0;">' +
          '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;"><b style="font-size:.88rem;">' + esc(r.child_name || '') + '</b>' + certPill(r.stype, r.lesson) + '<span style="font-size:.78rem;color:#898885;">' + esc(r.sub_date) + '</span></div>' +
          '<div class="ssct-likes" data-id="' + r.id + '" style="font-size:.76rem;color:#A7A6A3;margin-top:3px;">' +
          likeLine(r) +
          '</div></div>' +
          '<span style="white-space:nowrap;display:flex;gap:4px;">' +
          '<button type="button" class="btn btn-line ssct-like" data-id="' + r.id + '" style="' + likeBtnStyle(iLiked) + '">좋아요 ' + likes.length + '</button>' +
          '<button type="button" class="btn ' + (r.confirmed_by ? 'btn-line' : 'btn-solid') + ' ssct-ok" data-id="' + r.id + '" style="padding:3px 10px;font-size:.78rem;">' + (r.confirmed_by ? '확인 취소' : '✔ 확인') + '</button>' +
          '<button type="button" class="btn btn-line ssct-del" data-id="' + r.id + '" style="padding:3px 8px;font-size:.72rem;color:#A33A2A;">삭제</button></span></div>';
      }
      function groupHtml(g) {
        var isThis = g.ws === thisWs, isLast = g.ws === lastWs;
        var pend = g.rows.filter(function (r) { return !r.confirmed_by; }).length;
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin:2px 0 6px;padding:5px 9px;border-radius:2px;background:' + (isThis ? '#F9F8F5' : '#FDFCF9') + ';">' +
          '<b style="font-size:.8rem;color:var(--accent,#111111);">' + (isThis ? '이번 주 ' : (isLast ? '지난 주 ' : '')) + '<span style="font-weight:400;color:#898885;">' + weekLabel(g.ws) + '</span></b>' +
          '<span style="font-size:.74rem;color:#898885;">' + g.rows.length + '건' + (pend ? ' · 미확인 <b style="color:#A33A2A;">' + pend + '</b>' : '') + '</span></div>' +
          (g.rows.length ? g.rows.map(rowHtml).join('') : '<p style="color:#A7A6A3;font-size:.82rem;margin:0 0 10px 4px;">이번 주에는 조건에 맞는 인증이 없습니다.</p>');
      }
      var oldBtn = olderCnt
        ? '<button type="button" class="btn btn-line" id="ssctOld" style="width:100%;padding:6px;font-size:.78rem;margin-top:2px;">' + (showOld ? '▲ 지난 주 이전 접기' : '▼ 지난 주 이전 인증 ' + olderCnt + '건 보기') + '</button>'
        : '';
      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px;">' +
        '<b style="font-size:.9rem;color:var(--accent,#111111);">QT·필사·미션 인증 관리</b>' +
        '<span style="font-size:.78rem;color:#898885;">전체 ' + rows.length + '건 · 미확인 <b style="color:' + (pending ? '#A33A2A' : '#555555') + ';">' + pending + '건</b></span></div>' +
        (rows.length ?
          '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">' +
          ['all', 'QT', '필사', '미션'].map(function (t) {
            var on = fType === t;
            return '<button type="button" class="ssct-type" data-t="' + t + '" style="border:1px solid ' + (on ? 'var(--accent,#111111)' : '#D9D8D5') + ';background:' + (on ? 'var(--accent,#111111)' : '#fff') + ';color:' + (on ? '#fff' : 'var(--accent,#111111)') + ';border-radius:0;padding:3px 13px;font:inherit;font-size:.76rem;cursor:pointer;">' + (t === 'all' ? '전체' : t) + '</button>';
          }).join('') +
          '<label class="sw" style="font-size:.78rem;margin-left:4px;"><input type="checkbox" id="ssctPending"' + (fPending ? ' checked' : '') + '> 미확인만</label>' +
          '<select id="ssctChild" style="padding:4px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;font-size:.78rem;"><option value="">자녀 전체</option>' +
          childNames.map(function (n) { return '<option' + (fChild === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></div>' +
          '<div id="ssctList" style="max-height:440px;overflow:auto;">' +
          recent.map(groupHtml).join('') +
          (showOld ? older.map(groupHtml).join('') : '') +
          oldBtn + '</div>' :
          '<p style="color:#A7A6A3;font-size:.84rem;margin:4px 0 0;">아직 올라온 인증이 없습니다. 어린이가 대시보드에서 QT·필사 인증샷을 올리면 여기에 표시됩니다.</p>');
      // 확인·삭제·펼치기 뒤에도 보던 자리를 지킨다(같은 작업 안에서 복원하므로 화면이 튀지 않는다)
      var sc2 = box.querySelector('#ssctList'); if (sc2 && scTop) sc2.scrollTop = scTop;
      function find(id) { return rows.filter(function (x) { return String(x.id) === id; })[0]; }
      Array.prototype.forEach.call(box.querySelectorAll('.ssct-type'), function (b) { b.onclick = function () { fType = b.dataset.t; draw(); }; });
      var pd = box.querySelector('#ssctPending'); if (pd) pd.onchange = function () { fPending = pd.checked; draw(); };
      var cs = box.querySelector('#ssctChild'); if (cs) cs.onchange = function () { fChild = cs.value; draw(); };
      var ob = box.querySelector('#ssctOld'); if (ob) ob.onclick = function () { showOld = !showOld; render(true); };
      Array.prototype.forEach.call(box.querySelectorAll('.ssct-like'), function (b) {
        b.onclick = function () {
          var r = find(b.dataset.id); if (!r) return;
          // 성도용 좋아요와 같은 함수를 쓴다 — 내 계정으로 기록돼 동명이인이 있어도 정확히 취소된다
          if (b.disabled) return;
          b.disabled = true;
          brFetch('rpc/ss_toggle_like', { method: 'POST', body: JSON.stringify({ p_id: r.id }) })
            .then(function () { return brFetch('ss_submissions?select=liked_by&id=eq.' + r.id); })
            .then(function (rr) {
              // 목록 전체를 다시 그리면 보고 있던 자리를 잃는다(휴대폰에서 특히) — 이 줄만 고쳐 쓴다
              r.liked_by = (rr && rr[0] && rr[0].liked_by) || [];
              var mine = r.liked_by.indexOf(myName) >= 0;
              b.textContent = '좋아요 ' + r.liked_by.length;
              b.setAttribute('style', likeBtnStyle(mine));
              var ln = box.querySelector('.ssct-likes[data-id="' + r.id + '"]');
              if (ln) ln.innerHTML = likeLine(r);
              b.disabled = false;
            })
            .catch(function (e) {
              b.disabled = false;
              if (String(e.message).indexOf('인증 기록을 찾을 수 없') >= 0) {   // 그사이 지워진 인증 — 줄을 걷는다
                rows.splice(rows.indexOf(r), 1); render(true); ssFlash(el, false, '지워진 인증이라 목록에서 뺐습니다.'); return;
              }
              ssFlash(el, false, '좋아요 실패: ' + e.message);
            });
        };
      });
      Array.prototype.forEach.call(box.querySelectorAll('.ssct-ok'), function (b) {
        b.onclick = function () {
          var r = find(b.dataset.id); if (!r || b.disabled) return;
          if (r.confirmed_by && !confirm('확인을 취소할까요?')) return;
          var body = r.confirmed_by ? { confirmed_by: null, confirmed_at: null } : { confirmed_by: myName, confirmed_at: new Date().toISOString() };
          b.disabled = true;
          brFetch('ss_submissions?id=eq.' + r.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) })
            .then(function () { r.confirmed_by = body.confirmed_by; r.confirmed_at = body.confirmed_at; render(true); })   // 서버를 다시 읽지 않고 그 자리에서
            .catch(function (e) { b.disabled = false; ssFlash(el, false, '확인 실패: ' + e.message); });
        };
      });
      Array.prototype.forEach.call(box.querySelectorAll('.ssct-del'), function (b) {
        b.onclick = function () {
          var r = find(b.dataset.id); if (!r) return;
          if (!confirm((r.child_name || '') + ' 어린이의 ' + r.stype + ' 인증(' + r.sub_date + ')을 삭제할까요? (자동 지급된 달란트도 회수됩니다)')) return;
          brFetch('ss_submissions?id=eq.' + r.id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
            .then(function () { certRemoveFiles(r); rows = rows.filter(function (x) { return x !== r; }); render(true); loadSsStudents(el, ctx, me); })
            .catch(function (e) { ssFlash(el, false, '삭제 실패: ' + e.message); });
        };
      });
    }
    draw();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', waitLogin);
  else waitLogin();
})();
