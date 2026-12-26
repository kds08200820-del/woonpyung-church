/* ============================================================
   신앙 정원 — 처음 배우기 (2026-12-27 담임목사: 새 가입자가 날마다 하나씩, 배울 때마다 나무가 자라게)
   · 목록은 js/newcomer.js(WPLearn.STEPS), 진행·점수는 서버(SDK.learn*), 글은 i18n.js 의 learn.*
   · 하루 처음 들어올 때 한 번 '오늘의 안내' 대신 뜨고, 오른쪽 메뉴 칸에서 언제든 다시 연다
   · 심기·물 주기·아멘은 정원 안에서 저절로 알아차린다(g-learn 이벤트와 오늘 상태)
   GardenLearn.init({ i18n, sdk, hud, scene, sync, state }) · GardenLearn.start() → true 면 '오늘의 안내'를 띄우지 않는다
   ============================================================ */
window.GardenLearn = (function () {
  'use strict';
  var I, SDK, HUD, SCENE, syncNow, t, L = window.WPLearn, S = null, rec = null, busy = false, tries = 0;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function name(k) { var s = L.byKey(k); return s ? s.name : ''; }
  function day() { var s = SDK.session(); return (s ? s.uid : '') + I.todayStr(); }
  function seen(v) { try { if (v) localStorage.setItem('g_learn_day', v); return localStorage.getItem('g_learn_day'); } catch (e) { return ''; } }
  function nNow() { var k = S.current; return k ? L.STEPS.indexOf(L.byKey(k)) + 1 : L.STEPS.filter(function (x) { return S.steps[x.key]; }).length; }   // 배울 것이 있으면 그 번호, 없으면 마친 수
  function counts(k) { return S.current === k || (S.steps[k] === 'skip' && !S.today_done && S.status !== 'stopped'); }

  /* 정원 안에서 이미 한 것인가 */
  function already(k) {
    var st = HUD.state() || {};
    if (k === 'seed') return !!(st.garden && st.garden.chosen_at);
    if (k === 'water') return !!st.watered;
    if (k === 'qt') return HUD.todoItems().some(function (x) { return x.kind === 'qt_amen' && x.done; });
    return false;
  }
  function call(p) {
    if (busy) return Promise.resolve(null);
    busy = true;
    return p().then(function (r) { if (!r || !r.state) throw new Error('learn'); S = r.state; return r; })
      .then(function (r) { busy = false; paint(); return r; }, function () { busy = false; paint(); HUD.toast(t('learn.err')); return null; });
  }
  function done(k) {
    if (!S || !counts(k)) return Promise.resolve(null);
    return call(function () { return SDK.learnDo(k, 'done'); }).then(function (r) {
      if (r && k === 'water') $('gWaterBtn').classList.remove('gl-mark');
      if (r && r.gain > 0) { SCENE.floatXp(r.gain, '+' + I.fmtNum(r.gain) + ' XP'); SCENE.sparkle(10); setTimeout(syncNow, 700); }
      return r;
    });
  }

  /* ── 그리기 ── */
  function words() {
    if (S.status === 'stopped') return { h: t('learn.title'), p: t('learn.stopped'), b: 'resume' };
    if (S.status === 'finished' || S.status === 'closed') return { h: t('learn.end.t'), p: t('learn.end.p') };
    if (S.current) { var x = L.byKey(S.current); return { h: x.name, p: x.hint, b: 'go' }; }
    if (S.waiting) return { h: t('learn.wait.t'), p: t('learn.wait.p') };
    return { h: t('learn.done.t'), p: t('learn.done.p', { name: name(S.next) }) };
  }
  function paint() {
    var card = $('gLearn'); if (!card || !S) return;
    var w = words(), pr = t('learn.n', { n: I.fmtNum(nNow()), total: I.fmtNum(L.STEPS.length) });
    card.hidden = S.status === 'closed' && !rec;
    $('gLearnN').textContent = pr; $('gLearnM').textContent = w.h;
    if (!rec) return;
    var g = HUD.garden(), pic = SCENE.asset('plants/' + g.species + '-' + g.stage + '.webp');
    $('glPic').innerHTML = pic ? '<img alt="" src="' + esc(pic) + '">' : '';
    $('glStep').textContent = t('learn.title') + ' ' + pr; $('gmLearnTitle').textContent = w.h; $('glLead').textContent = w.p;
    $('glXp').hidden = !(S.current && S.xp > 0); $('glXp').textContent = t('learn.xp', { n: I.fmtNum(S.xp) });
    var go = $('glGo'); go.hidden = !w.b; go.disabled = busy; go.setAttribute('data-do', w.b || ''); go.textContent = w.b ? t('learn.' + w.b) : '';
    $('glOk').hidden = !!w.b;
    $('glSkip').hidden = !S.current; $('glStop').hidden = S.status !== 'active'; $('glSkip').disabled = $('glStop').disabled = busy;
    $('glList').innerHTML = L.STEPS.map(function (x, i) {
      var v = S.steps[x.key], now = S.current === x.key;
      return '<li class="gl-i' + (v === 'done' ? ' is-done' : '') + (now ? ' is-now' : '') + '"><span class="gl-n" aria-hidden="true">' + (v === 'done' ? '✓' : i + 1) + '</span><span class="gl-name">' + esc(x.name) +
        (v ? '<span class="g-sr"> · ' + esc(t(v === 'done' ? 'learn.s.done' : 'learn.s.skip')) + '</span>' : '') + '</span>' +
        (v ? '<button type="button" class="g-link" data-see="' + x.key + '" aria-label="' + esc(x.name + ' ' + t('learn.see')) + '">' + esc(t(v === 'skip' ? 'learn.go' : 'learn.see')) + '</button>' : '') + '</li>';
    }).join('');
  }
  function open() {
    if (rec || !S) return;
    rec = HUD.openModal('gmLearn', { initialFocus: S.current || S.status === 'stopped' ? '#glGo' : '#glOk', onClose: function () { rec = null; if (S.status === 'finished') SDK.learnSet('close').then(function (r) { if (r && r.state) { S = r.state; paint(); } }, function () { }); } });
    if (rec) paint();
  }
  /* 그 자리로 데려가기 */
  function go(k) {
    var x = L.byKey(k); if (!x) return;
    if (!x.garden) { location.href = L.url(x); return; }
    HUD.closeThen(rec, function () {
      if (k === 'seed') { if (already('seed')) { var p = $('gProfileBtn'); if (p) p.click(); } else HUD.openOnboarding(HUD.state()).then(function () { done('seed'); }); }
      else if (k === 'water') {
        var b = $('gWaterBtn'), tog = $('gRailTog'); if (!b || b.hidden) return;
        if (tog && tog.getAttribute('aria-expanded') === 'false') tog.click();
        b.scrollIntoView({ block: 'center' }); b.classList.add('gl-mark'); if (!b.disabled) b.focus({ preventScroll: true });
        setTimeout(function () { b.classList.remove('gl-mark'); }, 8000);
      }
      else if (k === 'qt') { if (HUD.qt()) HUD.openQt(); else { HUD.toast(t('qt.none')); done('qt'); } }   // 큐티가 없는 날은 본 것으로
    });
  }

  function auto() { return S.current && already(S.current) ? done(S.current) : Promise.resolve(null); }
  function popup() {
    if (document.body.classList.contains('g-modal-open') || (window.Garden3D && window.Garden3D.isOpen())) { if (tries++ < 20) setTimeout(popup, 3000); return; }
    seen(day()); open();
  }
  function start() {
    var s = SDK.session(), u = s && s.user;
    if (!L || !$('gmLearn') || !L.isNew(u)) return Promise.resolve(false);
    return SDK.learn().then(function (r) {
      if (!r || !r.ok || !r.eligible) return false;
      S = r; paint();
      return auto().then(function () {
        var on = S.status === 'finished' || (S.status === 'active' && !S.waiting);
        if (on && (seen() !== day() || S.status === 'finished')) popup();
        return on;
      });
    }).catch(function () { return false; });   // SQL 실행 전·끊김: 예전 그대로
  }
  function init(o) {
    I = o.i18n; SDK = o.sdk; HUD = o.hud; SCENE = o.scene; syncNow = o.sync; t = I.t;
    if (!$('gmLearn') || !L) return;
    $('gLearnBtn').addEventListener('click', open);
    $('glGo').addEventListener('click', function () { if (this.getAttribute('data-do') === 'resume') call(function () { return SDK.learnSet('resume'); }).then(auto); else go(S.current); });
    $('glSkip').addEventListener('click', function () { var k = S.current; if (k) call(function () { return SDK.learnDo(k, 'skip'); }).then(auto); });
    $('glStop').addEventListener('click', function () { call(function () { return SDK.learnSet('stop'); }).then(function (r) { if (r) HUD.closeModal(rec); }); });
    $('glList').addEventListener('click', function (e) { var b = e.target.closest('[data-see]'); if (b) go(b.getAttribute('data-see')); });
    document.addEventListener('g-learn', function (e) { if (S) done(e.detail).then(function (r) { if (r && r.gain > 0) setTimeout(function () { HUD.toast(t(S.next ? 'learn.toast' : 'learn.toast.last', { name: name(S.next) }), 4200); }, 2600); }); });
    // 다른 화면에서 배우고 돌아왔을 때(뒤로 가기·다른 탭)
    document.addEventListener('visibilitychange', function () { if (!document.hidden && S && !busy) SDK.learn().then(function (r) { if (r && r.eligible) { S = r; paint(); } }, function () { }); });
  }
  return { init: init, start: start, open: open };
})();
