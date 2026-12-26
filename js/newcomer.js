/* ============================================================
   처음 배우기 — 새 가입자 열흘 튜토리얼 (2026-12-27 담임목사)
   · 여기: 열 가지 목록 + 정원 밖 화면의 아래 띠(오늘 배울 것 · 찾아가면 표시 · 마치면 저장)
   · 정원 안의 창은 js/garden/learn.js, 진행·점수는 서버(supabase/20261227_0100_garden_tutorial.sql)
   · layout.js 가 새로 만든 계정일 때만 부른다. 기존 회원·SQL 실행 전·오류에는 아무것도 뜨지 않는다
   ============================================================ */
window.WPLearn = (function () {
  'use strict';
  var FROM = '2026-12-26';   // 이날보다 먼저 만든 계정은 서버에 묻지도 않는다(정확한 때는 서버가 정한다)
  // sel = 보여 줄 곳, wait = 아직 불러오는 중이라는 표시, tap = 눌러야 끝나는 것
  var STEPS = [
    { key: 'seed', name: '씨앗 고르고 심기', hint: '마음에 드는 씨앗을 골라 심어 보세요.', href: 'garden.html', garden: true },
    { key: 'water', name: '물 주기', hint: '「물 주기」를 눌러 보세요.', href: 'garden.html', garden: true },
    { key: 'qt', name: '매일 QT 아멘', hint: '오늘의 말씀을 읽고 「아멘」을 눌러 보세요.', href: 'garden.html', garden: true },
    { key: 'info', name: '내 정보 보기', hint: '교적 인증을 신청하는 곳입니다.', href: 'admin.html', sel: '#offeringBox', wait: '#offeringBody .qt-loading' },
    { key: 'notice', name: '공지 살펴보기', hint: '공지를 하나 눌러 보세요.', href: 'home.html', hash: '#homeNotice', sel: '#homeNoticeBox', tap: '#homeNoticeBox .nt-toggle' },
    { key: 'heart', name: '좋아요 누르기', hint: '사진을 열어 하트를 눌러 보세요.', href: 'story.html', hash: '#album', sel: '#hnBox', tap: '#hnBox .hn-slide', event: true },
    { key: 'worship', name: '예배순서와 주보 보기', hint: '주일마다 예배순서와 주보가 올라옵니다.', href: 'worship.html', sel: '#archive', wait: '#waMonths .wa-loading' },
    { key: 'dashboard', name: '대시보드 열기', hint: '내 신앙생활을 한곳에서 봅니다.', href: 'dashboard.html', sel: '#dashWelcome' },
    { key: 'offering', name: '헌금 내역 보기', hint: '내 헌금 내역이 여기에 있습니다.', href: 'dashboard.html', sel: '#offeringList', wait: '#offeringList .qt-loading' },
    { key: 'forms', name: '신청서 살펴보기', hint: '행사가 있으면 여기서 신청합니다.', href: 'forms.html', sel: '#apPage', wait: '#apPage .qt-loading' }
  ];
  function byKey(k) { return STEPS.filter(function (s) { return s.key === k; })[0] || null; }
  function url(s) { return s.href + (s.garden ? '' : '?learn=' + s.key + (s.hash || '')); }
  function isNew(u) { return !!(u && u.created_at && String(u.created_at) >= FROM); }
  var api = { STEPS: STEPS, byKey: byKey, url: url, isNew: isNew };
  if (document.getElementById('gRoot')) return api;   // 정원은 learn.js 가 맡는다

  var bar = null, S = null, step = null, uid = '', busy = false, saved = false, timer = 0;
  var want = ''; try { want = new URLSearchParams(location.search).get('learn') || ''; } catch (e) { }
  function today() { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function rpc(name, args) { return window.__sb.rpc(name, args).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function here(s) { return (location.pathname.split('/').pop() || '').replace(/\.html$/, '') === s.href.replace(/\.html$/, ''); }

  function style() {
    var st = document.createElement('style');
    st.textContent =
      '.wpl{position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:90;box-sizing:border-box;width:min(560px,calc(100vw - 24px));display:flex;align-items:center;gap:12px;padding:12px 8px 12px 14px;background:#fff;color:#111;border:1px solid #111;border-radius:2px;box-shadow:0 10px 28px rgba(17,17,17,.18)}' +
      '.wpl-pic{flex:0 0 40px;width:40px;height:48px;object-fit:contain;object-position:bottom}.wpl-t{flex:1 1 auto;min-width:0;word-break:keep-all;line-height:1.45}' +
      '.wpl-t small{display:block;font-size:.78rem;color:#666}.wpl-t b{display:block;font-size:.98rem}.wpl-t span{display:block;font-size:.86rem;color:#444}' +
      '.wpl-go{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 14px;border:0;border-radius:2px;background:#111;color:#fff;font:inherit;font-size:.9rem;font-weight:700;text-decoration:none;cursor:pointer;user-select:none}.wpl-go:disabled{opacity:.55}' +
      '.wpl-x{flex:0 0 40px;width:40px;height:44px;border:0;background:none;color:#666;font-size:1.3rem;cursor:pointer}.wpl [hidden]{display:none}' +
      '.wpl-on{outline:3px solid #C98A2B!important;outline-offset:6px;scroll-margin:96px 0 120px}body.wpl-pad{padding-bottom:104px}body.wpl-pad .install-bar{display:none}' +
      '@media (max-width:420px){.wpl{gap:8px;padding-left:10px}.wpl-pic{display:none}}';
    document.head.appendChild(st);
  }
  function draw(top, title, line, btn) {
    if (!bar) {
      style();
      bar = document.createElement('div'); bar.className = 'wpl'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '처음 배우기');
      bar.innerHTML = '<img class="wpl-pic" alt=""><div class="wpl-t" role="status"><small></small><b></b><span></span></div><span class="wpl-act"></span><button type="button" class="wpl-x" aria-label="오늘은 닫기">&times;</button>';
      bar.querySelector('.wpl-x').addEventListener('click', function () { put('wpl_hide', uid + today()); off(); });
      document.body.appendChild(bar); document.body.classList.add('wpl-pad');
    }
    var n = Object.keys((S && S.steps) || {}).filter(function (k) { return S.steps[k] === 'done'; }).length;
    bar.querySelector('.wpl-pic').src = 'images/garden/default/plants/olive-' + (n >= 10 ? 3 : n >= 5 ? 2 : n >= 2 ? 1 : 0) + '-s.webp';
    bar.querySelector('small').textContent = top; bar.querySelector('b').textContent = title;
    var sp = bar.querySelector('.wpl-t span'); sp.textContent = line || ''; sp.hidden = !line;
    var act = bar.querySelector('.wpl-act'); act.innerHTML = '';
    if (btn) {
      var el = document.createElement(btn.href ? 'a' : 'button'); el.className = 'wpl-go'; el.textContent = btn.text;
      if (btn.href) el.href = btn.href; else { el.type = 'button'; el.addEventListener('click', btn.fn); }
      act.appendChild(el);
    }
  }
  function off() {
    clearInterval(timer);
    if (bar) { bar.remove(); bar = null; document.body.classList.remove('wpl-pad'); }
    Array.prototype.forEach.call(document.querySelectorAll('.wpl-on'), function (x) { x.classList.remove('wpl-on'); });
  }
  function no(s) { return '처음 배우기 ' + (STEPS.indexOf(s) + 1) + ' / ' + STEPS.length; }
  function counts() { return !!S && (S.current === step.key || (S.steps[step.key] === 'skip' && !S.today_done && S.status !== 'stopped')); }

  function finish() {
    if (busy || saved) return;
    clearInterval(timer);
    if (!counts()) { saved = true; draw(no(step), step.name, '다시 보았습니다.', { text: '내 정원', href: 'garden.html' }); return; }
    busy = true; draw(no(step), step.name, '저장하는 중…');
    rpc('garden_tutorial_do', { p_church: 'woonpyung', p_step: step.key, p_act: 'done' }).then(function (r) {
      if (r && r.why === 'garden') { draw(no(step), step.name, '정원을 먼저 열어 주세요.', { text: '내 정원', href: 'garden.html' }); return; }
      if (!r || !r.ok) throw new Error('do');
      saved = true; S = r.state;
      draw('잘하셨습니다', step.name, r.gain > 0 ? '나무 성장 +' + r.gain + ' XP' : '', { text: '정원에서 보기', href: 'garden.html' });
    }).catch(function () {
      draw(no(step), step.name, '저장하지 못했습니다.', { text: '다시', fn: function () { finish(); } });
    }).then(function () { busy = false; });
  }
  /* 배우는 화면: 그 자리를 표시하고, 본 것(2.5초)이나 누른 것으로 끝낸다. 찾는 것이 없으면 「살펴봤습니다」 */
  function guide() {
    var seen = 0, ticks = 0, moved = null, asked = false;
    draw(no(step), step.name, step.hint);
    if (step.event) window.addEventListener('wp-learn', function (e) { if (e.detail === step.key) finish(); });
    else if (step.tap) document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest(step.tap)) finish(); });
    timer = setInterval(function () {
      if (document.hidden || saved || busy) return;
      ticks++;
      if (step.key === 'offering') { var tab = document.querySelector('.dash-tab[data-tab="me"][aria-selected="false"]'); if (tab && ticks < 20) tab.click(); }
      var el = document.querySelector(step.sel), ready = el && el.offsetParent !== null && !(step.wait && document.querySelector(step.wait));
      if (ready && step.tap) ready = !!document.querySelector(step.tap);
      if (ready) {
        if (moved !== el) { moved = el; el.classList.add('wpl-on'); }
        if (seen === 0 || seen === 3) { var r0 = el.getBoundingClientRect(); if (r0.top < 60 || r0.top > innerHeight - 200) el.scrollIntoView({ block: r0.height > innerHeight * .6 ? 'start' : 'center' }); }
        seen++;
        var r = el.getBoundingClientRect(), inView = r.top < innerHeight - 90 && r.bottom > 60;
        if (!step.tap && inView && seen >= 6) finish();
      } else if (!asked && ticks > 20) {
        asked = true; draw(no(step), step.name, '', { text: '살펴봤습니다', fn: function () { finish(); } });
      }
    }, 500);
  }
  function start(user) {
    if (uid || !isNew(user)) return;
    uid = user.id;
    rpc('garden_tutorial', { p_church: 'woonpyung' }).then(function (s) {
      if (!s || !s.ok || !s.eligible) return;
      S = s;
      var w = byKey(want);
      if (w && here(w) && (s.member || !/^(dashboard|offering)$/.test(w.key))) { step = w; guide(); return; }   // 정원에서 「해 보기」·「보기」로 왔다
      if (!s.current || get('wpl_hide') === uid + today()) return;
      step = byKey(s.current); if (!step) return;
      if (here(step) && !(step.hash && location.hash !== step.hash)) { guide(); return; }
      draw(no(step), step.name, '', { text: '해 보기', href: url(step) });
    }).catch(function () { });   // SQL 실행 전·끊김: 조용히
  }
  function ready(sb) {
    if (!sb || !sb.auth) return;
    sb.auth.onAuthStateChange(function (ev, ses) { if (ses && ses.user) setTimeout(function () { start(ses.user); }, 0); });
  }
  if (window.__sb) ready(window.__sb); else window.addEventListener('sb-ready', function (e) { ready((e.detail && e.detail.sb) || window.__sb); });
  return api;
})();
