/* ============================================================
   신앙 정원 — HUD (레일·서재·큐티 팝업·창고·첫 심기·예배 띠·하단 바·토스트·모달 공통)
   · 모달 공통: window.ModalNav(layout.js) + 포커스 가둠·복귀 + 드래그 밖 닫힘 방지(누르기·놓기 둘 다 배경일 때만)
     + Esc 는 맨 위 창만 + role=dialog aria-modal + 배경 스크롤 잠금(body.g-modal-open)
   · 문구는 전부 GardenI18n.t(), 백엔드가 쓰는 고정값은 GardenI18n.db
   · 네트워크는 전부 GardenSDK 를 통해서만
   ============================================================ */
window.GardenHud = (function () {
  'use strict';
  var I, SDK, SCENE, t, P = {};
  var H = { state: null, offline: false, qt: null, qtDate: '', amenDone: false, rankMsg: '', doneKinds: {}, talentLabel: '', svcForce: '', onPlanted: null };
  // 모두의 성경 읽기(modu_day)는 할 일에서 뺐다(2026-10-23 담임목사) — 보상 규칙은 그대로라 읽으면 달란트·XP 는 들어온다
  var TASK_KINDS = ['water', 'login', 'qt_amen', 'bible_day', 'worship_sunday', 'worship_weekday', 'audiobook_chapter', 'heart_given'];
  var TASK_HREF = { bible_day: 'dashboard.html', audiobook_chapter: 'audiobook.html', heart_given: 'home.html#ssGrowth', modu_day: 'modu/' };
  var SEED_ICON = { sunflower: '🌻', olive: '🫒', fig: '🍐', grape: '🍇', mustard: '🌼', lily: '🌷' };
  var WX_ICON = { clear: '☀️', night: '🌙', cloudy: '☁️', fog: '🌫️', rain: '🌧️', snow: '❄️' };
  /* 예배 묶음 — index.html 이 쓰는 ?v= 그대로(이미 올라간 파일은 건너뜀) */
  var BUNDLE_CSS = ['css/worship.css?v=20261025acc1'];
  var BUNDLE_JS = ['js/bulletins.js?v=20261227pub1', 'js/bulletins-live.js?v=20261227pub1', 'js/gyodok-data.js?v=20260926ws', 'js/hymn-data.js?v=20260927meta', 'modu/ccm-data.js?v=20260928ccm2', 'js/worship.js?v=20261023lib1'];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function show(el, on) { if (el) el.hidden = !on; }
  function label(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'object') { var l = I.locale(); if (v[l]) return v[l]; if (v.ko) return v.ko; for (var k in v) if (v[k]) return String(v[k]); }
    return String(v);
  }

  /* ── 토스트(한 번에 하나, 새것이 오면 교체) ── */
  var toastT = 0;
  function learned(k) { document.dispatchEvent(new CustomEvent('g-learn', { detail: k })); }   // 처음 배우기(learn.js)에 알린다
  function toast(msg, ms) {
    var el = $('gToast'); if (!el) return;
    el.textContent = msg; el.hidden = false;
    el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.remove('is-on'); setTimeout(function () { if (!el.classList.contains('is-on')) el.hidden = true; }, 320); }, ms || 2600);
  }

  /* ── 모달 공통 ── */
  var mstack = [];
  var FOC = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function openModal(id, o) {
    o = o || {};
    var m = $(id); if (!m || !m.hidden) return null;
    var rec = { id: id, el: m, opener: document.activeElement, onClose: o.onClose, closed: false, depth: 0, nav: false };
    m.hidden = false;
    document.body.classList.add('g-modal-open');
    mstack.push(rec);
    rec.doClose = function () {
      if (rec.closed) return; rec.closed = true;
      var i = mstack.indexOf(rec); if (i >= 0) mstack.splice(i, 1);
      m.hidden = true;
      if (!mstack.length) document.body.classList.remove('g-modal-open');
      try { if (rec.opener && rec.opener.focus && document.contains(rec.opener)) rec.opener.focus({ preventScroll: true }); } catch (e) { }
      if (rec.onClose) { try { rec.onClose(); } catch (e) { } }
    };
    if (window.ModalNav) { ModalNav.open(rec.doClose); rec.depth = ModalNav.count(); rec.nav = true; }
    var box = m.querySelector('[role="dialog"]');
    if (box && !box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
    setTimeout(function () {
      if (rec.closed) return;
      var f = o.initialFocus ? m.querySelector(o.initialFocus) : null;
      if (!f) { var list = m.querySelectorAll(FOC); for (var i = 0; i < list.length; i++) { if (!list[i].hasAttribute('data-close') && list[i].offsetParent !== null) { f = list[i]; break; } } }
      try { (f || box || m).focus({ preventScroll: true }); } catch (e) { }
    }, 30);
    return rec;
  }
  function closeModal(rec) {
    if (!rec || rec.closed) return;
    if (rec.nav && window.ModalNav && ModalNav.count() === rec.depth) ModalNav.close(); else rec.doClose();
  }
  // 창을 닫고, 그 '뒤로 가기'(ModalNav — 늦게 끝난다)가 끝난 다음 fn. 닫자마자 입체 창·다른 창을 열면
  // 새 창이 history 를 쌓은 뒤에 늦은 '뒤로'가 와서 새 창을 바로 닫아 버린다(이웃 정원 방문이 안 열리던 까닭, 2026-10-23)
  function closeThen(rec, fn) {
    if (!rec || rec.closed) { fn(); return; }
    var done = false;
    function go() { if (done) return; done = true; window.removeEventListener('popstate', onPop); fn(); }
    function onPop() { setTimeout(go, 0); }
    window.addEventListener('popstate', onPop);
    closeModal(rec);
    if (rec.closed) go(); else setTimeout(go, 700);
  }
  function recOf(id) { for (var i = mstack.length - 1; i >= 0; i--) if (mstack[i].id === id) return mstack[i]; return null; }
  function topModal() { return mstack[mstack.length - 1] || null; }
  function isTop(rec) { return !!rec && topModal() === rec && (!rec.nav || !window.ModalNav || ModalNav.count() === rec.depth); }
  function bindModal(id) {
    var m = $(id); if (!m) return;
    var bd = m.querySelector('.g-backdrop'), down = false;
    if (bd) {
      bd.addEventListener('pointerdown', function (e) { down = (e.target === bd); });
      bd.addEventListener('click', function (e) { if (down && e.target === bd) closeModal(recOf(id)); down = false; });
    }
    Array.prototype.forEach.call(m.querySelectorAll('[data-close]'), function (b) { if (b !== bd) b.addEventListener('click', function () { closeModal(recOf(id)); }); });
    m.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var list = Array.prototype.filter.call(m.querySelectorAll(FOC), function (x) { return x.offsetParent !== null; });
      if (!list.length) { e.preventDefault(); return; }
      var first = list[0], last = list[list.length - 1], act = document.activeElement;
      if (e.shiftKey && (act === first || !m.contains(act))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (act === last || !m.contains(act))) { e.preventDefault(); first.focus(); }
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var top = topModal(); if (!top || !isTop(top)) return;
    e.preventDefault(); closeModal(top);
  });

  /* ── 상태 도우미 ── */
  function stageIdx(s) { return Math.max(0, Math.min(5, (s | 0) - 1)); }
  function garden() {
    var g = (H.state && H.state.garden) || {};
    // 서버 단계는 1부터(씨앗=1, garden_stage) — 화면(그림·이름·게이지)은 0부터 세므로 하나 뺀다
    return { species: g.species || 'sunflower', plant_name: g.plant_name || '', stage: stageIdx(g.stage), plant_xp: g.plant_xp | 0, xp_total: g.xp_total | 0, talent_balance: g.talent_balance | 0, plants_done: g.plants_done | 0, chosen_at: g.chosen_at || null };
  }
  function speciesList() {
    var list = ((H.state && H.state.species) || []).filter(function (s) { return s && s.slug && s.active !== false; });
    if (list.length) return list;
    return ['sunflower', 'olive', 'fig'].map(function (slug) { return { slug: slug, name: t('species.' + slug), stage_xp: [0, 150, 500, 1000, 1600, 2200], done_xp: 2800 }; });
  }
  function speciesOf(slug) { var L = speciesList(); for (var i = 0; i < L.length; i++) if (L[i].slug === slug) return L[i]; return null; }
  function speciesName(slug) { var s = speciesOf(slug); var n = s ? label(s.name) : ''; return n || (I.has('species.' + slug) ? t('species.' + slug) : slug); }
  function stageName(slug, stage) {
    var s = speciesOf(slug), names = s && s.stage_names;
    if (names && typeof names === 'object' && !Array.isArray(names)) names = names[I.locale()] || names.ko;
    if (Array.isArray(names) && names[stage]) return String(names[stage]);
    return t('stage.' + stage);
  }
  function rulesMap() { var m = {}; ((H.state && H.state.rules) || []).forEach(function (r) { if (r && r.kind && r.active !== false) m[r.kind] = r; }); return m; }
  function kindLabel(kind, rules) { var r = (rules || rulesMap())[kind]; var l = r ? label(r.label) : ''; return l || (I.has('kind.' + kind) ? t('kind.' + kind) : kind); }
  function avatarKeyOf(url) { var m = String(url || '').match(/char-([a-z0-9-]+)\.webp/); return m ? m[1] : ''; }

  /* ── 레일 ── */
  // 교회 설정의 글자는 {"ko":"달란트","en":"Talents"} 처럼 언어별 묶음일 수 있다 — 지금 언어 것을 고른다
  function labelOf(v) {
    if (v && typeof v === 'object') { var loc = String(I.locale() || 'ko'); return v[loc] || v[loc.split('-')[0]] || v.ko || v.en || ''; }
    return v ? String(v) : '';
  }
  function fmtTal(n) { return I.fmtNum(Math.round((+n || 0) * 10) / 10); }
  /* 달란트 잔액을 바꿔 그린다(내 땅·열매 따기 뒤) */
  function setTalent(v) {
    var g = garden(); if (g && v != null) g.talent_balance = +v;
    $('gTalentNum').textContent = fmtTal(g ? g.talent_balance : v);
    if (store.rec) $('gmStoreNum').textContent = fmtTal(g ? g.talent_balance : v);
  }
  /* ── 믿음 나무 열매 따기 (state.fruit 는 2단계 SQL 뒤에만 온다 — 없으면 단추도 숨긴다) ── */
  var FR = { on: false, layer: null };
  function fruitLeft() { var f = (H.state || {}).fruit; if (!f || !f.per_day) return []; var out = []; for (var n = 1; n <= f.per_day; n++) if ((f.picked || []).indexOf(n) < 0) out.push(n); return out; }
  function renderFruitBtn() {
    var b = $('gFruitBtn'), fb = $('gFarmBtn'), st = H.state || {};
    if (fb) show(fb, st.fruit !== undefined && !H.offline);
    if (!b) return;
    var f = st.fruit, left = fruitLeft();
    show(b, !!(f && f.per_day > 0));
    if (!f || !f.per_day) { fruitMode(false); return; }
    b.disabled = !left.length;
    b.textContent = left.length ? (FR.on ? t('fruit.done') : t('fruit.open', { n: left.length })) : t('fruit.none');
    if (!left.length) fruitMode(false);
  }
  function fruitMode(on) {
    FR.on = !!on;
    if (FR.layer) { FR.layer.remove(); FR.layer = null; }
    window.removeEventListener('resize', placeFruits); window.removeEventListener('scroll', placeFruits);
    if (!FR.on) return;
    var layer = document.createElement('div'); layer.className = 'g-fruit-layer'; layer.setAttribute('role', 'group'); layer.setAttribute('aria-label', t('fruit.layer'));
    var sp = (garden() || {}).species || 'olive';
    fruitLeft().forEach(function (n) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'g-fruit'; b.setAttribute('data-n', n);
      b.setAttribute('aria-label', t('fruit.aria', { n: n }));
      b.innerHTML = '<img alt="" draggable="false" src="images/garden/farm/fruit-' + esc(sp) + '.webp" onerror="this.parentNode.classList.add(\'noimg\');this.remove()">';
      b.addEventListener('click', function () { pickFruit(b); });
      layer.appendChild(b);
    });
    document.body.appendChild(layer); FR.layer = layer;
    placeFruits();
    window.addEventListener('resize', placeFruits); window.addEventListener('scroll', placeFruits, { passive: true });
  }
  function placeFruits() {
    var L = FR.layer, pl = document.querySelector('.g-plant-anchor .g-plant'); if (!L || !pl) return;
    var r = pl.getBoundingClientRect(), fixed = getComputedStyle($('gScene')).position === 'fixed';
    L.style.position = fixed ? 'fixed' : 'absolute';
    L.style.left = r.left + (fixed ? 0 : window.scrollX) + 'px'; L.style.top = r.top + (fixed ? 0 : window.scrollY) + 'px';
    L.style.width = r.width + 'px'; L.style.height = r.height + 'px';
    var bs = L.querySelectorAll('.g-fruit'), tot = (H.state.fruit || {}).per_day || bs.length;
    Array.prototype.forEach.call(bs, function (b) {
      var n = +b.getAttribute('data-n'), a = n * 2.39996, rr = 0.3 + 0.7 * Math.sqrt((n - 0.5) / tot);
      b.style.left = (50 + Math.cos(a) * rr * 30) + '%'; b.style.top = (30 + Math.sin(a) * rr * 16) + '%';
    });
  }
  function pickFruit(b) {
    if (b.disabled) return; b.disabled = true; b.classList.add('is-going');
    SDK.pickFruit(+b.getAttribute('data-n')).then(function (r) {
      if (!r || !r.ok) { b.disabled = false; b.classList.remove('is-going'); toast(t('fruit.err')); return; }
      if (r.picked) SCENE.floatXp(0, '+' + fmtTal(r.gain) + ' ' + H.talentLabel);
      H.state.fruit = r.fruit; setTalent(r.talent_balance);
      setTimeout(function () { b.remove(); renderFruitBtn(); }, 420);
    }).catch(function () { b.disabled = false; b.classList.remove('is-going'); toast(t('fruit.err')); });
  }
  /* ── 정원에 물 주기 (하루 한 번, 3단계 SQL 뒤에만 — state.watered 가 있을 때) ── */
  function renderWaterBtn() {
    var b = $('gWaterBtn'), sb = $('gShopBtn'), st = H.state || {}, on = st.watered !== undefined && !H.offline;
    if (sb) show(sb, on && !!window.GardenShop);
    if (!b) return;
    show(b, on);
    var r = rulesMap().water;
    b.disabled = !!st.watered;
    b.textContent = st.watered ? t('water.done') : t('water.go.n', { n: fmtTal(r ? r.talent : 2) });
  }
  function doWater() {
    var b = $('gWaterBtn'); if (b) b.disabled = true;
    SDK.water().then(function (r) { if (!r || !r.ok) throw new Error('water'); afterWater(r); })
      .catch(function () { if (b) b.disabled = false; toast(t('water.err')); });
  }
  function afterWater(r) {
    if (!H.state) return;
    H.state.watered = true; H.doneKinds.water = 1;
    if (r.talent_balance != null) setTalent(r.talent_balance);
    if (r.watered && +r.gain > 0) { SCENE.floatXp(0, '+' + fmtTal(r.gain) + ' ' + H.talentLabel); SCENE.sparkle(10); toast(t('water.thanks', { n: fmtTal(r.gain) })); }
    else toast(t('water.done.msg'));
    renderWaterBtn(); renderTodo(); learned('water');
  }
  function renderRail() {
    var st = H.state || {}, g = garden(), ch = st.church || {};
    H.talentLabel = labelOf(ch.talent_label) || t('talent.unit');
    $('gTalentNum').textContent = fmtTal(g.talent_balance); $('gTalentUnit').textContent = H.talentLabel;
    renderFruitBtn(); renderWaterBtn();
    var streak = st.qt_streak | 0;
    show($('gStreak'), streak > 0); $('gStreakText').textContent = t('rail.streak', { n: I.fmtNum(streak) });
    show($('gOffline'), H.offline);
    renderGrowth(); renderTodo(); renderLevel();
  }
  // 정원 레벨 — 모은 마음(xp_total)으로. 레벨 1에서 시작, 다음 레벨까지 마음 100 × 지금 레벨 (2026-10-23 담임목사: 내 모습 위에)
  // 레벨은 성경의 네 정원을 따라 간다: 에덴동산(1~9) → 겟세마네 동산(10~19) → 솔로몬의 동산(20~29) → 하나님의 낙원(30~)
  var LV_GARDENS = [{ from: 1, key: 'eden' }, { from: 10, key: 'gethsemane' }, { from: 20, key: 'solomon' }, { from: 30, key: 'paradise' }];
  function gardenLevel(xp) {
    var lv = 1, need = 100; xp = Math.max(0, +xp || 0);
    while (xp >= need) { xp -= need; lv++; need = 100 * lv; }
    var g = LV_GARDENS[0]; LV_GARDENS.forEach(function (x) { if (lv >= x.from) g = x; });
    return { lv: lv, left: need - xp, garden: g.key };
  }
  function renderLevel() {
    var el = $('gMeLv'); if (!el) return;
    var L = gardenLevel(garden().xp_total);
    el.querySelector('b').textContent = t('me.level', { garden: t('lv.' + L.garden), n: I.fmtNum(L.lv) });
    el.querySelector('small').textContent = t('me.level.next', { n: I.fmtNum(L.left) });
    el.title = t('lv.' + L.garden) + ' — ' + t('lv.' + L.garden + '.d');
    el.hidden = false;
  }
  function renderGrowth() {
    var g = garden(), sp = speciesOf(g.species) || {}, th = Array.isArray(sp.stage_xp) ? sp.stage_xp : [0, 150, 500, 1000, 1600, 2200], done = sp.done_xp || 2800;
    var cur = th[g.stage] || 0, next = g.stage >= 5 ? done : (th[g.stage + 1] || done);
    var pct = next > cur ? Math.max(0, Math.min(100, Math.round((g.plant_xp - cur) / (next - cur) * 100))) : 100;
    $('gGrowStage').textContent = (g.plant_name ? g.plant_name + ' · ' : '') + stageName(g.species, g.stage);
    $('gGrowXp').textContent = t('growth.xp', { cur: I.fmtNum(g.plant_xp), next: I.fmtNum(next) });
    $('gGrowFill').style.width = pct + '%';
    var fill = $('gGrowFill').parentNode; fill.setAttribute('aria-valuenow', String(pct)); fill.setAttribute('aria-label', t('growth.title'));
    var d = $('gGrowDone'); d.textContent = g.plants_done > 0 ? t('growth.done', { n: I.fmtNum(g.plants_done) }) : t('growth.first');
  }
  function isDone(kind) {
    var td = (H.state && H.state.today) || {};
    if (kind === 'login' && td.checked_in) return true;
    if (kind === 'qt_amen' && H.amenDone) return true;
    if (kind === 'water' && H.state && H.state.watered) return true;
    var kinds = td.kinds || td.done;
    if (Array.isArray(kinds) && kinds.indexOf(kind) >= 0) return true;
    if (kinds && typeof kinds === 'object' && !Array.isArray(kinds) && (kinds[kind] | 0) > 0) return true;
    return !!H.doneKinds[kind];
  }
  /* 오늘의 할 일 목록(오른쪽 메뉴·안내 도우미가 같이 쓴다) */
  function todoItems() {
    var rules = rulesMap(), dow = I.nowParts().dow, items = [];
    TASK_KINDS.forEach(function (k) {
      var r = rules[k]; if (!r) return;
      if (k === 'worship_sunday' && dow !== 0) return;
      if (k === 'login' && rules.water) return;
      if (k === 'worship_weekday' && dow === 0) return;
      items.push({ kind: k, rule: r, done: isDone(k), talent: +r.talent || 0, xp: r.xp | 0 });
    });
    ssTasks(rules).forEach(function (x) { items.push(x); });
    (H.bapt || []).forEach(function (f) { items.push({ kind: 'bapt_form', label: f.title || t('forms.title'), sub: f.t_kind ? t('forms.mineKind', { kind: f.t_kind }) : t('forms.mine'), href: 'forms.html?f=' + encodeURIComponent(f.id), done: false, talent: 0, xp: 0, rule: {} }); });
    items.forEach(function (it) { it.label = it.label || kindLabel(it.kind, rules); it.href = it.href || TASK_HREF[it.kind] || ''; });
    return items;
  }
  /* 다음 단계까지 (안내 도우미) */
  function growthInfo() {
    var g = garden(), sp = speciesOf(g.species) || {}, th = Array.isArray(sp.stage_xp) ? sp.stage_xp : [0, 150, 500, 1000, 1600, 2200], done = sp.done_xp || 2800;
    var next = g.stage >= 5 ? done : (th[g.stage + 1] || done);
    return { name: g.plant_name || speciesName(g.species), stage: stageName(g.species, g.stage), next: g.stage >= 5 ? '' : stageName(g.species, g.stage + 1), need: Math.max(0, next - (g.plant_xp | 0)), last: g.stage >= 5 };
  }
  function renderTodo() {
    var ul = $('gTodoList'); if (!ul) return;
    var rules = rulesMap(), items = todoItems();
    ul.innerHTML = '';
    show($('gTodoEmpty'), !items.length);
    var cnt = $('gTodoCount');
    if (cnt) { cnt.textContent = t('todo.count', { done: items.filter(function (x) { return x.done; }).length, total: items.length }); show(cnt, items.length > 0); }
    items.forEach(function (it) {
      var li = document.createElement('li'); li.className = 'g-todo-item' + (it.done ? ' is-done' : '');
      var href = it.href || TASK_HREF[it.kind], tag = href ? 'a' : 'button', lab = it.label || kindLabel(it.kind, rules);
      // 받는 것: 달란트와 XP 를 함께 (주일학교 인증의 달란트는 어린이에게)
      var rw = (it.talent > 0 ? '<span class="g-todo-tal">+' + esc(fmtTal(it.talent)) + ' ' + esc(H.talentLabel) + '</span>' : '') +
        (it.xp > 0 ? '<span class="g-todo-xp">+' + esc(I.fmtNum(it.xp)) + ' XP</span>' : '');
      var inner = '<span class="g-todo-chk" aria-hidden="true">' + (it.done ? '✓' : '') + '</span><span class="g-todo-label">' + esc(lab) +
        (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</span>' + (rw ? '<span class="g-todo-rw">' + rw + '</span>' : '');
      var b = document.createElement(tag); b.className = 'g-todo-btn'; b.innerHTML = inner; b.setAttribute('data-kind', it.kind);
      if (href) b.href = href; else b.type = 'button';
      b.setAttribute('aria-label', lab + (it.done ? ' · ' + t('todo.done') : ''));
      if (it.kind === 'qt_amen') b.addEventListener('click', function () { if (H.qt) openQt(); else toast(t('qt.none')); });
      else if (it.kind === 'login') b.addEventListener('click', function () { toast(it.done ? t('todo.login.done') : t('todo.login.todo')); });
      else if (it.kind === 'water') b.addEventListener('click', function () { if (it.done) toast(t('water.done.msg')); else doWater(); });
      else if (it.kind.indexOf('worship') === 0) b.addEventListener('click', function () { var bn = $('gBanner'); if (bn && !bn.hidden) bn.click(); else toast(t('todo.worship.none')); });
      li.appendChild(b); ul.appendChild(li);
    });
  }
  /* 주일학교 인증(어린이 본인·보호자): 오늘 QT · 이번 주 필사 · 이번 주 미션 중 아직 안 한 것만 — 누르면 대시보드 인증 칸으로 */
  function ssTasks(rules) {
    var ss = H.state && H.state.ss, out = []; if (!ss || !ss.kids) return out;
    var ms = ss.mission;
    ss.kids.forEach(function (k) {
      var who = k.self ? '' : k.name, href = k.self ? 'dashboard.html' : 'dashboard.html#kids';
      function add(kind, label, talent, sub) {
        var r = rules[kind] || {};
        out.push({ kind: kind, label: label + (who ? ' · ' + who : ''), sub: sub || '', href: href, done: false, talent: +talent || 0, xp: r.xp | 0, rule: r });
      }
      if (!k.qt) add('ss_qt', t('todo.ss.qt'), ss.qt_talent);
      if (!k.pilsa) add('ss_pilsa', t('todo.ss.pilsa'), ss.pilsa_talent, t('todo.ss.week'));
      if (ms) {
        var dd = ms.daily_days | 0, n = k.mission_n | 0;
        var need = dd > 0 ? (n < dd && !k.mission_today) : n === 0;
        if (need) add('ss_mission', t('todo.ss.mission'), ms.talent, ms.title + (dd > 0 ? ' · ' + (ms.by_pilsa && !ms.consecutive ? n + '/' + dd : t('todo.ss.daily', { n: n, d: dd })) : ''));
      }
    });
    return out;
  }
  function setWeather(wx, phase) {
    var chip = $('gWx'); if (!chip) return;
    if (!wx) { chip.hidden = true; return; }
    var w = SCENE.weatherOf(wx.code), ic = (w === 'clear' && phase === 'night') ? WX_ICON.night : WX_ICON[w];
    $('gWxIc').textContent = ic || '';
    $('gWxText').textContent = (wx.temp != null ? Math.round(wx.temp) + '°' : '') + ' ' + t('wx.' + w);
    chip.setAttribute('aria-label', t('wx.label', { w: t('wx.' + w), temp: wx.temp != null ? Math.round(wx.temp) : '' }) + ' · ' + t('wx.open'));
    chip.title = t('wx.open');
    chip.hidden = false;
  }

  /* ── 서재: 오늘의 큐티 ── */
  function loadQt() {
    var today = I.todayStr();
    show($('gQtLoading'), true); show($('gQtEmpty'), false); show($('gQtCard'), false);
    return SDK.qtToday(today).then(function (q) {
      show($('gQtLoading'), false);
      if (!q) { show($('gQtEmpty'), true); return; }
      H.qt = q; H.qtDate = String(q.sermon_date || today).slice(0, 10); H.rankMsg = '';
      var isToday = H.qtDate === today, badge = (isToday ? t('qt.badge.today') : t('qt.badge.recent')) + ' · ' + H.qtDate.replace(/-/g, '.');
      $('gQtBadge').textContent = badge; $('gQtTitle').textContent = q.title || ''; $('gQtRef').textContent = q.scripture || '';
      $('gmQtBadge').textContent = badge; $('gmQtTitle').textContent = q.title || t('qt.title'); $('gmQtRef').textContent = q.scripture || '';
      show($('gQtCard'), true);
      var lb = $('gQtListen');
      if (!(window.WPCTts && window.WPCTts.supported && window.WPCQtText)) lb.hidden = true;
      else {
        lb.hidden = false;
        var readText = window.WPCQtText.readTextFromRow(q), preText = [q.title || '', q.scripture || ''].filter(Boolean).join(' ');
        lb.onclick = function () { window.WPCTts.toggle(readText, lb, t('qt.listen'), { date: H.qtDate, trackEl: $('gmQtBody'), preText: preText }); };
      }
      return SDK.amenState(H.qtDate).then(function (done) { H.amenDone = !!done; renderQtDone(); renderTodo(); }).catch(function () { });
    }).catch(function () { show($('gQtLoading'), false); show($('gQtEmpty'), true); });
  }
  /* ── 서재: 지금 받는 신청서 (신청 기간 동안만 — 서버 시계로 app_open_forms 가 거른다. SQL 전이면 조용히 숨는다) ── */
  function loadForms() {
    var box = $('gForms'); if (!box || !SDK.openForms) return Promise.resolve();
    return Promise.all([SDK.openForms(), SDK.formsPending ? SDK.formsPending() : null, SDK.myFormTargets ? SDK.myFormTargets() : [], SDK.myTargetInfo ? SDK.myTargetInfo() : null]).then(function (rs) {
      var rows = (rs[0] || []).filter(function (f) { return f.show_hero !== false; }), pend = rs[1], mine = rs[2] || [], info = rs[3];
      if (Array.isArray(info)) mine = info.map(function (x) { return x.form_id; });
      var infoOf = function (id) { return (info || []).filter(function (x) { return String(x.form_id) === String(id); })[0] || {}; };
      // 학습·세례 신청 대상 → 오늘의 할 일 · '오늘의 안내'(guide.js — 새 대상이면 한 번 저절로 열림) — 담임목사가 정한 종류·알림 문구를 함께
      H.bapt = (rs[0] || []).filter(function (f) { return mine.indexOf(f.id) >= 0 || mine.indexOf(String(f.id)) >= 0; })
        .map(function (f) { var x = infoOf(f.id); return Object.assign({}, f, { t_kind: x.kind || '', t_note: x.note || '' }); });
      renderTodo();
      if (H.bapt.length && window.GardenGuide && window.GardenGuide.targets) window.GardenGuide.targets(H.bapt);
      if (!rows.length) { box.hidden = true; box.innerHTML = ''; return; }
      var nowMs = Date.now();
      box.innerHTML = '<h3 class="g-forms-t" id="gFormsT">' + esc(t('forms.title')) + '</h3>' + rows.map(function (f) {
        var close = f.close_at ? new Date(f.close_at) : null, d = close ? Math.max(0, Math.ceil((close.getTime() - nowMs) / 86400000)) : null;
        var when = [f.event_date ? String(f.event_date).slice(5).replace('-', '.') + (f.event_time ? ' ' + String(f.event_time).slice(0, 5) : '') : '', f.place || ''].filter(Boolean).join(' · ');
        var until = close ? t('forms.until', { m: close.getMonth() + 1, d: close.getDate(), dd: d === 0 ? t('forms.today') : 'D-' + d }) : '';
        var pd = pend && pend[f.id], adm = '';
        if (pd) adm = '<a class="g-form-pay' + (pd.claimed ? ' is-claimed' : '') + '" href="affairs.html?tab=forms&f=' + encodeURIComponent(f.id) + '&filter=' + (pd.claimed ? 'claimed' : 'due') + '">' +
          esc(t(pd.claimed ? 'forms.pay.claimed' : 'forms.pay', { n: pd.claimed || pd.n })) + '</a>';
        var isMine = mine.indexOf(f.id) >= 0 || mine.indexOf(String(f.id)) >= 0;   // 학습·세례 신청 대상으로 확정된 분
        var bt = H.bapt.filter(function (x) { return String(x.id) === String(f.id); })[0];
        return '<div class="g-form-card' + (isMine ? ' is-mine' : '') + '">' +
          (isMine ? '<span class="g-form-badge">' + esc(bt && bt.t_kind ? t('forms.mineKind', { kind: bt.t_kind }) : t('forms.mine')) + '</span>' : '') +
          '<b class="g-form-name">' + esc(f.title || '') + '</b>' +
          (when ? '<span class="g-form-when">' + esc(when) + '</span>' : '') +
          (until ? '<span class="g-form-until">' + esc(until) + '</span>' : '') +
          '<span class="g-form-acts"><a class="g-form-go" href="forms.html?f=' + encodeURIComponent(f.id) + '">' + esc(t('forms.go')) + '</a>' + adm + '</span></div>';
      }).join('');
      box.hidden = false;
    }).catch(function () { box.hidden = true; });
  }
  function renderQtDone() { var d = $('gQtDone'); if (!d) return; d.hidden = !H.amenDone; d.textContent = t('qt.amen.done'); }
  function bibleHTML(text) {
    return String(text || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean).map(function (ln) {
      var m = ln.match(/^(\d+)\s*(.*)$/);
      return m ? '<div class="g-verse"><span class="g-vn">' + m[1] + '</span><span>' + esc(m[2]) + '</span></div>' : '<div class="g-verse"><span>' + esc(ln) + '</span></div>';
    }).join('');
  }
  function paraHTML(text) {
    var s = String(text || ''); if (!s.trim()) return '';
    if (/<[a-z][\s\S]*>/i.test(s)) return s;   /* 관리자가 쓴 서식(HTML) 원고는 대시보드와 같게 그대로 */
    return s.split(/\n{2,}/).map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  }

  /* ── 큐티 팝업(데스크톱: 캐릭터 오른쪽 말풍선 / 폰: 시트) ── */
  var qtRec = null;
  function openQt() {
    if (!H.qt || qtRec) return;
    var q = H.qt;
    $('gmQtBody').innerHTML =
      (q.qt_bible_text ? '<div class="g-bible">' + bibleHTML(q.qt_bible_text) + '</div>' : '') +
      (q.content ? '<h3 class="g-qh">' + esc(t('qt.meditation')) + '</h3><div class="g-qb">' + paraHTML(q.content) + '</div>' : '') +
      (q.prayer ? '<h3 class="g-qh">' + esc(t('qt.prayer')) + '</h3><div class="g-qb">' + paraHTML(q.prayer) + '</div>' : '');
    renderAmen();
    var box = $('gmQt').querySelector('.g-mbox'), ro = null;
    if (window.ResizeObserver) { try { ro = new ResizeObserver(function () { positionQt(); }); } catch (e) { ro = null; } }
    qtRec = openModal('gmQt', { onClose: function () { qtRec = null; window.removeEventListener('resize', positionQt); if (ro) ro.disconnect(); } });
    positionQt(); requestAnimationFrame(positionQt); setTimeout(positionQt, 350);
    window.addEventListener('resize', positionQt);
    if (ro) ro.observe(box);
  }
  function positionQt() {
    var m = $('gmQt'), box = m && m.querySelector('.g-mbox'); if (!box || m.hidden) return;
    if (window.innerWidth <= 760) { box.style.left = ''; box.style.top = ''; box.classList.remove('is-bubble'); return; }
    box.classList.add('is-bubble');                       /* 먼저 말풍선 크기로 바꾼 뒤 잰다 */
    var a = SCENE.anchors().bubble, p = SCENE.project(a.x, a.y);
    var w = box.offsetWidth || 440, h = box.offsetHeight || 420;
    var left = Math.round(Math.min(Math.max(8, p.x), window.innerWidth - w - 8));
    var top = Math.round(Math.min(Math.max(80, p.y - 24), Math.max(8, window.innerHeight - h - 8)));
    if (box.style.left !== left + 'px') box.style.left = left + 'px';
    if (box.style.top !== top + 'px') box.style.top = top + 'px';
  }
  function renderAmen() {
    var box = $('gmAmen'); if (!box) return;
    if (H.amenDone) {
      box.innerHTML = '<div class="g-amen-done">' + esc(H.rankMsg || t('amen.done')) + '</div>';
      if (!H.rankMsg) SDK.amenRank(H.qtDate).then(function (rank) { if (rank) { H.rankMsg = t('amen.rank', { n: I.fmtNum(rank) }); var d = box.querySelector('.g-amen-done'); if (d) d.textContent = H.rankMsg; } });
      return;
    }
    box.innerHTML = '<label class="g-amen-row"><input type="checkbox" id="gAmenChk"><span>' + esc(t('amen.label')) + '</span></label><p class="g-amen-err" id="gAmenErr" hidden></p>';
    var chk = $('gAmenChk'), busy = false;
    chk.addEventListener('change', function () {
      if (!chk.checked || busy) return;
      busy = true; chk.disabled = true; box.classList.add('is-busy');
      SDK.amen(H.qtDate).then(function () {
        H.amenDone = true; H.doneKinds.qt_amen = true;
        renderAmen(); renderQtDone(); renderTodo(); toast(t('amen.saved')); learned('qt');
        return SDK.sync().then(applySync).catch(function () { });
      }).catch(function (e) {
        chk.disabled = false; chk.checked = false; busy = false; box.classList.remove('is-busy');
        var err = $('gAmenErr'); err.textContent = SDK.notReady(e) ? t('amen.err.table') : t('amen.err.save'); err.hidden = false;
      });
    });
  }

  /* ── 창고(원장 30건씩) ── */
  var store = { offset: 0, total: 0, busy: false, rec: null };
  function openStore() {
    if (store.rec) return;
    var g = garden();
    var isWallet = !!(H.state && H.state.wallet);
    $('gmStoreTitle').textContent = t(isWallet ? 'wallet.title' : 'store.title');
    if ($('gmStoreSub')) $('gmStoreSub').textContent = t(isWallet ? 'wallet.sub' : 'store.sub');
    var top = $('gmWalletTop'); if (top) { top.innerHTML = ''; show(top, isWallet); }
    if (isWallet && top) loadWallet(top);
    $('gmStoreNum').textContent = fmtTal(g.talent_balance); $('gmStoreUnit').textContent = H.talentLabel;
    $('gmStoreList').innerHTML = ''; $('gmStoreTotal').textContent = '';
    store.offset = 0; store.total = 0; show($('gmStoreEmpty'), false); show($('gmStoreMore'), false);
    store.rec = openModal('gmStore', { onClose: function () { store.rec = null; } });
    loadMore();
  }
  function loadWallet(top) {
    top.innerHTML = '<p class="g-empty">' + esc(t('store.loading')) + '</p>';
    SDK.wallet().then(function (w) {
      if (!w || !w.ok) throw new Error('wallet');
      setTalent(w.balance);
      var L = H.talentLabel;
      var sum = '<div class="g-wl-sum"><div><span>' + esc(t('wallet.earned')) + '</span><b>' + esc(fmtTal(w.earned)) + '</b></div>' +
        '<div><span>' + esc(t('wallet.spent')) + '</span><b>' + esc(fmtTal(w.spent)) + '</b></div>' +
        '<div><span>' + esc(t('wallet.month')) + '</span><b>' + esc(fmtTal(w.month)) + '</b></div></div>';
      var rules = (w.rules || []).filter(function (r) { return r.kind !== 'tutorial'; }).map(function (r) {
        var v = r.kind === 'edu_done' ? t('wallet.rule.edu') : r.kind === 'ss_talent' ? t('wallet.rule.ss') : (+r.talent ? '+' + fmtTal(r.talent) + ' ' + L : '');
        if (+r.xp) v += (v ? ' · ' : '') + t('wallet.rule.xp', { n: r.xp });
        return '<li><span>' + esc(label(r.label) || r.kind) + (r.daily_cap ? ' <small>' + esc(t('wallet.cap', { n: r.daily_cap })) + '</small>' : '') + '</span><b>' + esc(v) + '</b></li>';
      }).join('');
      // 수확과 투자 (2026-10-23 담임목사: "수확량, 금액이 나와야 합니다") — 원장 종류별 합계(by_kind)로
      var K = {}; (w.by_kind || []).forEach(function (k) { K[k.kind] = k; });
      function kv(kind, f) { var k = K[kind]; return k ? +k[f] || 0 : 0; }
      var hIn = 0, hN = 0, gOut = 0;
      var hRows = [['crop_pick', 'wallet.h.crop'], ['harvest', 'wallet.h.item'], ['fruit_pick', 'wallet.h.tree'], ['tree_sell', 'wallet.h.sell']].map(function (x) {
        var n = K[x[0]] ? K[x[0]].n | 0 : 0, v = kv(x[0], 'in'); hIn += v; hN += n;
        return n ? '<li><span>' + esc(t(x[1])) + ' <small>' + esc(t('wallet.h.n', { n: I.fmtNum(n) })) + '</small></span><b class="is-in">+' + esc(fmtTal(v)) + '</b></li>' : '';
      }).join('');
      var iRows = [['seed', 'wallet.i.seed'], ['shop_buy', 'wallet.i.shop'], ['land_buy', 'wallet.i.land'], ['land_convert', 'wallet.i.dae'], ['tree_buy', 'wallet.i.treebuy'], ['dig', 'wallet.i.dig']].map(function (x) {
        var n = K[x[0]] ? K[x[0]].n | 0 : 0, v = kv(x[0], 'out'); if (x[0] === 'seed' || x[0] === 'shop_buy') gOut += v;
        return n && v ? '<li><span>' + esc(t(x[1])) + ' <small>' + esc(t('wallet.n', { n: n })) + '</small></span><b class="is-out">−' + esc(fmtTal(v)) + '</b></li>' : '';
      }).join('');
      var harvest = '<details class="g-wl-box g-wl-harvest" open><summary>' + esc(t('wallet.harvest')) + '</summary>' +
        '<div class="g-wl-hsum"><div><span>' + esc(t('wallet.h.qty')) + '</span><b>' + esc(t('wallet.h.n', { n: I.fmtNum(hN) })) + '</b></div>' +
        '<div><span>' + esc(t('wallet.h.amt')) + '</span><b class="is-in">+' + esc(fmtTal(hIn)) + '</b></div>' +
        '<div><span>' + esc(t('wallet.h.cost')) + '</span><b class="is-out">−' + esc(fmtTal(gOut)) + '</b></div>' +
        '<div><span>' + esc(t('wallet.h.roi')) + '</span><b>' + esc(gOut > 0 ? t('wallet.h.x', { n: (Math.round(hIn / gOut * 100) / 100).toFixed(2) }) : '—') + '</b></div></div>' +
        ((hRows || iRows) ? '<ul class="g-wl-list">' + hRows + iRows + '</ul>' : '<p class="g-wl-note">' + esc(t('wallet.h.none')) + '</p>') +
        '<p class="g-wl-note">' + esc(t('wallet.h.note')) + '</p></details>';
      var by = (w.by_kind || []).map(function (k) {
        var v = (+k['in'] ? '+' + fmtTal(k['in']) : '') + (+k.out ? (+k['in'] ? ' / ' : '') + '−' + fmtTal(k.out) : '');
        var kl = (!k.label || k.label === k.kind) && I.has('kind.' + k.kind) ? t('kind.' + k.kind) : k.label;
        return '<li><span>' + esc(kl) + ' <small>' + esc(t('wallet.n', { n: k.n })) + '</small></span><b class="' + (+k['in'] >= +k.out ? 'is-in' : 'is-out') + '">' + esc(v) + '</b></li>';
      }).join('');
      top.innerHTML = sum + harvest +
        '<details class="g-wl-box" open><summary>' + esc(t('wallet.rules')) + '</summary><p class="g-wl-note">' + esc(t('wallet.xp.note', { n: w.xp_day || 10 })) + '</p><ul class="g-wl-list">' + rules + '</ul></details>' +
        (by ? '<details class="g-wl-box"><summary>' + esc(t('wallet.by')) + '</summary><ul class="g-wl-list">' + by + '</ul></details>' : '') +
        '<h3 class="g-wl-h">' + esc(t('wallet.history')) + '</h3>';
    }).catch(function () { top.innerHTML = ''; });
  }
  function loadMore() {
    if (store.busy) return;
    store.busy = true;
    var btn = $('gmStoreMore'), empty = $('gmStoreEmpty');
    btn.disabled = true; btn.textContent = t('store.loading'); show(btn, true);
    SDK.history(30, store.offset).then(function (r) {
      var rows = (r && r.rows) || [], rules = rulesMap();
      store.total = (r && r.total) | 0;
      rows.forEach(function (row) { appendRow(row, rules); });
      store.offset += rows.length;
      empty.textContent = t('store.empty'); show(empty, store.offset === 0);
      $('gmStoreTotal').textContent = store.total ? t('store.total', { n: I.fmtNum(store.total), shown: I.fmtNum(store.offset) }) : '';
      show(btn, store.offset < store.total);
    }).catch(function (e) {
      empty.textContent = SDK.notReady(e) ? t('store.notready') : t('store.err'); show(empty, store.offset === 0); show(btn, false);
    }).then(function () { store.busy = false; btn.disabled = false; btn.textContent = t('store.more'); });
  }
  function appendRow(row, rules) {
    var li = document.createElement('li'); li.className = 'g-led';
    var when = row.at ? I.fmtDate(new Date(row.at)) : '';
    li.innerHTML = '<span class="g-led-k">' + esc(kindLabel(row.kind, rules)) + '</span><span class="g-led-d">' + esc(when) + '</span>' +
      '<span class="g-led-x">' + ((row.xp | 0) ? '+' + esc(I.fmtNum(row.xp | 0)) + ' XP' : '') + '</span>' +
      '<span class="g-led-t">' + ((+row.talent || 0) ? ((row.talent > 0 ? '+' : '') + esc(fmtTal(row.talent)) + ' ' + esc(H.talentLabel)) : '') + '</span>';
    $('gmStoreList').appendChild(li);
  }

  /* ── 첫 심기(온보딩): 1 닉네임·내 모습 → 2 씨앗·이름 ── */
  var ob = { step: 1, avatar: 'a', species: '', rec: null, busy: false, resolve: null, planted: null, mode: 'plant', savedAvatar: '', avx: null, draft: null };
  /* 내 모습 만들기(avatar.js) — 저장된 키(설정값 또는 예전 그림 키)에서 출발해 하나하나 고친다.
     첫 심기는 설정값이 없으면 기본 모습에서. 모습 바꾸기를 저장 없이 닫으면 그 모습을 이번 방문 동안 남겨 두었다가 이어서 고친다 */
  function startAvatar(me, plant) {
    var AV = window.GardenAvatar, key = me.avatar_key || avatarKeyOf(me.avatar_url) || '';
    var base = plant && !AV.isCustom(key) ? AV.defaults() : AV.fromKey(key), draft = !plant && ob.draft;
    if (!ob.avx) ob.avx = AV.editor($('gObAvatars'), { t: t, onChange: function (s) { ob.avatar = AV.encode(s); markPic(''); SCENE.setCharacter(ob.avatar, { nickname: $('gObNick').value }); } });
    ob.avx.set(draft || base, base);
    ob.avatar = AV.encode(draft || base);
    /* 그림 캐릭터(2026-11-11): 저장된 것이 그림 키면 그 그림을 고른 채로 연다 */
    drawPics();
    if (!draft && key && !AV.isCustom(key) && PIC_KEYS.indexOf(key) >= 0) { ob.avatar = key; markPic(key); } else markPic('');
    $('gObDraft').hidden = !draft;
    if (draft) SCENE.setCharacter(ob.avatar, { nickname: me.nickname || '' });
  }
  /* 그림 캐릭터 고르기 — images/garden/default/chars/char-<키>.webp. 새 그림(m5~f8)을 앞에, 예전 그림을 뒤에 */
  var PIC_KEYS = ['m5', 'f5', 'm6', 'f6', 'm7', 'f7', 'm8', 'f8', 'pastor', 'm1', 'f1', 'm2', 'f2', 'm3', 'f3', 'm4', 'f4'];
  function markPic(k) {
    Array.prototype.forEach.call($('gObPics').querySelectorAll('button'), function (b) { b.setAttribute('aria-checked', b.getAttribute('data-k') === k ? 'true' : 'false'); });
  }
  function drawPics() {
    var host = $('gObPics'); if (host.childNodes.length) return;
    host.innerHTML = PIC_KEYS.filter(function (k) { return SCENE.has('chars/char-' + k + '.webp'); }).map(function (k) {
      return '<button type="button" class="g-pic" role="radio" aria-checked="false" data-k="' + k + '"><img alt="" loading="lazy" src="' + esc(SCENE.asset('chars/char-' + k + '.webp')) + '"></button>';
    }).join('');
    host.addEventListener('click', function (e) {
      var b = e.target.closest('.g-pic'); if (!b) return;
      ob.avatar = b.getAttribute('data-k'); markPic(ob.avatar);
      SCENE.setCharacter(ob.avatar, { nickname: $('gObNick').value });
    });
  }
  /* 모습 바꾸기 — 첫 심기 창의 1단계(이름·모습)만 열어 저장한다. 저장 없이 닫으면 원래 모습으로 되돌린다 */
  function openProfile() {
    if (ob.rec || !H.state) return;
    var me = H.state.me || {};
    ob.mode = 'profile'; ob.busy = false; ob.resolve = null;
    ob.savedAvatar = me.avatar_key || avatarKeyOf(me.avatar_url) || 'a';
    $('gObNick').value = String(me.nickname || '').slice(0, 20);
    startAvatar(me, false);
    $('gObErr').hidden = true;
    showStep(1);
    ob.rec = openModal('gmPlant', { initialFocus: '#gObNick', onClose: function () {
      ob.rec = null;
      if (ob.mode === 'profile') {
        ob.draft = window.GardenAvatar.isCustom(ob.avatar) && ob.avatar !== window.GardenAvatar.encode(window.GardenAvatar.fromKey(ob.savedAvatar)) ? ob.avx.get() : null;   /* 그림 캐릭터를 고른 채 닫았으면 남겨 둘 초안이 없다 */
        SCENE.setCharacter((H.state && H.state.me && H.state.me.avatar_key) || ob.savedAvatar, { avatarUrl: H.state && H.state.me && H.state.me.avatar_url, nickname: (H.state && H.state.me && H.state.me.nickname) || '' });
      }
      ob.mode = 'plant';
    } });
  }
  function openOnboarding(st) {
    return new Promise(function (resolve) {
      if (ob.rec) { resolve(null); return; }
      ob.mode = 'plant'; ob.resolve = resolve; ob.planted = null; ob.busy = false;
      var me = (st && st.me) || {};
      $('gObNick').value = String(me.nickname || '').slice(0, 20);
      startAvatar(me, true);
      SCENE.setCharacter(ob.avatar, { nickname: me.nickname || '' });
      var list = speciesList();
      ob.species = list[0].slug;
      $('gObSeeds').innerHTML = list.map(function (s) {
        var desc = I.has('species.' + s.slug + '.desc') ? t('species.' + s.slug + '.desc') : '';
        return '<button type="button" class="g-seed" role="radio" data-sp="' + esc(s.slug) + '" aria-checked="false"><span class="g-seed-ic" aria-hidden="true">' + (SEED_ICON[s.slug] || '🌱') + '</span><b>' + esc(label(s.name) || speciesName(s.slug)) + '</b>' + (desc ? '<small>' + esc(desc) + '</small>' : '') + '</button>';
      }).join('');
      Array.prototype.forEach.call($('gObSeeds').querySelectorAll('.g-seed'), function (b) {
        b.addEventListener('click', function () { selectSeed(b.getAttribute('data-sp')); });
      });
      selectSeed(ob.species, true);
      $('gObErr').hidden = true;
      showStep(1);
      ob.rec = openModal('gmPlant', { initialFocus: '#gObNick', onClose: function () { ob.rec = null; var r = ob.resolve; ob.resolve = null; if (r) r(ob.planted); } });
    });
  }
  function selectSeed(slug, init) {
    var prev = ob.species; ob.species = slug;
    Array.prototype.forEach.call($('gObSeeds').querySelectorAll('.g-seed'), function (x) { var on = x.getAttribute('data-sp') === slug; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', String(on)); });
    var nameEl = $('gObName');
    if (init || !nameEl.value || nameEl.value === speciesName(prev)) nameEl.value = speciesName(slug).slice(0, 12);
    SCENE.setPlant(slug, 0, { animate: !init });
  }
  function showStep(n) {
    ob.step = n;
    show($('gObStep1'), n === 1); show($('gObStep2'), n === 2);
    var prof = ob.mode === 'profile';
    $('gmPlantTitle').textContent = prof ? t('profile.title') : t(n === 1 ? 'onboard.step1.title' : 'onboard.step2.title');
    $('gObStepNum').textContent = prof ? '' : t('onboard.step', { n: n, total: 2 });
    $('gObNext').textContent = prof ? t('profile.save') : t('onboard.next');
    setTimeout(function () { try { (n === 1 ? $('gObNick') : $('gObName')).focus({ preventScroll: true }); } catch (e) { } }, 30);
  }
  function bindOnboarding() {
    $('gObNext').addEventListener('click', function () {
      var nick = $('gObNick').value.trim();
      if (!nick || nick.length > 20) { $('gObErr').textContent = t('onboard.err.nick'); $('gObErr').hidden = false; $('gObNick').focus(); return; }
      $('gObErr').hidden = true; SCENE.setCharacter(ob.avatar, { nickname: nick });
      if (ob.mode !== 'profile') { showStep(2); return; }
      if (ob.busy) return;                                         /* 모습 바꾸기: 저장하고 닫는다 (이중 저장 막기) */
      ob.busy = true;
      var btn = $('gObNext'); btn.disabled = true; btn.textContent = t('profile.saving');
      SDK.setProfile({ nickname: nick, avatar_key: ob.avatar })
        .then(function (r) {
          if (!r || r.ok === false) throw new Error((r && r.why) || 'profile');
          if (H.state) { H.state.me = r.me || H.state.me || {}; H.state.me.nickname = nick; H.state.me.avatar_key = ob.avatar; SDK.saveState(H.state); }
          ob.mode = 'saved'; ob.draft = null; closeModal(ob.rec); renderRail(); toast(t('profile.done'));
        })
        .catch(function (e) { var err = $('gObErr'); err.textContent = SDK.notReady(e) ? t('onboard.err.notready') : t('onboard.err.save'); err.hidden = false; })
        .then(function () { ob.busy = false; btn.disabled = false; btn.textContent = ob.mode === 'profile' ? t('profile.save') : t('onboard.next'); });
    });
    if ($('gProfileBtn')) $('gProfileBtn').addEventListener('click', openProfile);
    // 내 모습 칸: 장면이 인물 그림을 정할 때마다 같은 그림 + 이름
    document.addEventListener('g-character', function (e) {
      var d = e.detail || {}, pic = $('gMePic'), nm = $('gMeName'); if (!pic) return;
      pic.innerHTML = d.src ? '<img alt="" draggable="false" src="' + esc(d.src) + '">' : '';
      pic.classList.toggle('is-avx', !!(window.GardenAvatar && window.GardenAvatar.isCustom(d.key)));
      if (nm) { nm.textContent = d.nickname || ''; nm.hidden = !d.nickname; }
    });
    $('gObNick').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('gObNext').click(); } });
    $('gObBack').addEventListener('click', function () { showStep(1); });
    $('gObName').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('gObPlant').click(); } });
    $('gObPlant').addEventListener('click', function () {
      if (ob.busy) return;
      var nick = $('gObNick').value.trim().slice(0, 20), name = $('gObName').value.trim().slice(0, 12) || speciesName(ob.species).slice(0, 12);
      if (!ob.species) return;
      ob.busy = true;
      var btn = $('gObPlant'), orig = t('onboard.plant'); btn.disabled = true; btn.textContent = t('onboard.planting'); $('gObErr').hidden = true;
      SDK.setProfile({ nickname: nick, avatar_key: ob.avatar })   /* 내 모습은 키(설정값 20자, avatar.js)로 저장 — avatar_url 은 https 사진용 */
        .then(function (r) { if (r && r.ok === false) throw new Error(r.why || 'profile'); if (r && r.me && H.state) H.state.me = r.me; return SDK.setPlant(ob.species, name); })
        .then(function (r) {   /* 처음 온 사람은 정원 자리가 아직 없다(why:sync) → 만들고 한 번 더 심는다 (2026-12-27) */
          return r && r.why === 'sync' ? SDK.sync().then(function () { return SDK.setPlant(ob.species, name); }) : r;
        })
        .then(function (r) {
          if (!r || r.ok === false) throw new Error((r && r.why) || 'plant');
          if (r.state) { H.state = r.state; SDK.saveState(H.state); }
          else if (H.state) { H.state.garden = H.state.garden || {}; H.state.garden.species = ob.species; H.state.garden.plant_name = name; H.state.garden.chosen_at = new Date().toISOString(); }
          if (H.state && H.state.me) { H.state.me.nickname = nick; H.state.me.avatar_key = ob.avatar; }
          ob.planted = { species: ob.species, name: name, nickname: nick, avatar: ob.avatar };
          closeModal(ob.rec);
          syncPlot(true); renderRail();
          toast(t('onboard.done', { name: name }));
        })
        .catch(function (e) {
          var err = $('gObErr'); err.textContent = SDK.notReady(e) ? t('onboard.err.notready') : t('onboard.err.save'); err.hidden = false;
        })
        .then(function () { ob.busy = false; btn.disabled = false; btn.textContent = orig; });
    });
  }

  /* ── 예배 띠 (modu/worship-banner.js 의 SCHED/tick 이식, 교회 시간대 시계) ── */
  var BN = { cur: null, okCache: {}, timer: 0, loading: null };
  /* 1부 예배 종료 — 목회자가 '1부 예배 종료'를 누르면 서버(worship_end)에 기록되고, 모든 화면이 10초 안에 2부 카운트다운으로 바뀐다 */
  var EN = { state: null, ready: false, at: 0, busy: false };
  function endedPart(date, part) { return !!(EN.state && EN.state.date === date && +EN.state.part === part && !H.svcForce); }
  function pollEnd(force) {
    var now = Date.now(); if (!force && now - EN.at < 10000) return; EN.at = now;
    if (!SDK.worshipEndState) return;
    SDK.worshipEndState().then(function (st) {
      if (st === undefined) { EN.ready = false; return; }   // SQL 전 — 아무것도 바뀌지 않는다
      var was = !!EN.state; EN.ready = true; EN.state = st && st.part ? st : null;
      if (!!EN.state !== was) {
        tick();
        if (EN.state) SDK.canBroadcast().then(function (ok) { if (ok) toast(t('end.notice')); }).catch(function () { });
      } else syncEnd(BN.cur);
    });
  }
  function sched() {
    var D = I.db;
    return [
      { kind: 'dawn', label: t('svc.dawn'), time: t('svc.dawn.time'), days: [1, 2, 3, 4, 5, 6], from: 5 * 60, to: 6 * 60, lead: 30, cal: D.cal_dawn, svc: D.svc_dawn },   /* 2026-11-11: 시작 5시(예전 4:30) — js/worship.js 와 같게 */
      { kind: 'wed', label: t('svc.wed'), time: t('svc.wed.time'), days: [3], from: 11 * 60, to: 12 * 60, lead: 60, cal: D.cal_wed, svc: D.svc_wed },
      { kind: 'sunday', part: 1, label: t('svc.sun1'), time: t('svc.sun1.time'), days: [0], from: 9 * 60 + 20, to: 10 * 60 + 40, lead: 200, cal: '', svc: D.svc_sun1 },
      { kind: 'sunday', part: 2, label: t('svc.sun2'), time: t('svc.sun2.time'), days: [0], from: 11 * 60, to: 12 * 60 + 30, lead: 30, cal: '', svc: D.svc_sun2 }
    ];
  }
  function sundayBulletin(date) { var B = window.BULLETINS; if (!Array.isArray(B)) return null; for (var i = 0; i < B.length; i++) if (B[i] && B[i].date === date) return B[i]; return null; }
  function combinedSunday(date) {
    var b = sundayBulletin(date); if (!b) return false;
    if (b.combined === true || b.combined === false) return b.combined;
    var txt = (b.news || []).map(function (n) { return (n.title || '') + ' ' + (n.detail || ''); }).join(' ') + ' ' + (b.note || '') + ' ' + (b.notice || '');
    return new RegExp(I.db.combined_re).test(txt);
  }
  function applySunday(L, comb) {
    var p1 = L[2], p2 = L[3];
    p1.days = comb ? [] : [0];
    p2.single = !!comb; p2.label = comb ? t('svc.sun') : t('svc.sun2'); p2.lead = comb ? 200 : 30; p2.svc = comb ? I.db.svc_sun : I.db.svc_sun2;
  }
  function pname(sc) { return sc.kind === 'sunday' && !sc.single && sc.part ? t('svc.part', { n: sc.part }) + ' ' : ''; }
  function joined(date) { try { return localStorage.getItem('ws_joined_' + date); } catch (e) { return null; } }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function showBanner(title, count, state, sc, left) {
    return;   /* 2026-11-11 담임목사: 정원 안에서는 예배 안내(예배 띠·방송실 전체화면·설교하기)를 띄우지 않는다 — 첫 화면(home.html)에서만. 아래는 예전 동작 */
    var b = $('gBanner'); if (!b) return;
    BN.state = state; BN.title = title; BN.left = left == null ? null : left;
    $('gBnT').textContent = title; $('gBnC').textContent = count || '';
    b.dataset.state = state; b.dataset.kind = sc.kind; b.dataset.part = sc.part ? String(sc.part) : ''; b.dataset.svc = sc.svc || '';
    b.classList.toggle('is-live', state === 'live'); b.hidden = false; BN.cur = sc;
    document.body.classList.add('g-has-banner');
    syncPreach(sc); syncBcast(sc); syncEnd(sc);
  }
  function hideBanner() { var b = $('gBanner'); if (b) b.hidden = true; BN.cur = null; BN.state = ''; BN.left = null; document.body.classList.remove('g-has-banner'); syncPreach(null); syncBcast(null); syncEnd(null); }
  /* 설교하기(발표자 모드) — 예배 띠가 뜰 때 관리자(담임목사)에게만. 누르면 새 탭에서 목회 행정이 그날 그 예배 설교를 발표자 모드로 연다
     (홈 화면 worship.js preachRow 와 같은 주소: affairs.html?present=sunday|wed|dawn&date=YYYY-MM-DD) — 2026-10-25 담임목사 "설교자용 보기가 안 나옵니다" */
  function syncPreach(sc) {
    var p = $('gPreach'); if (!p) return;
    if (!sc || !SDK.isSiteAdmin) { p.hidden = true; document.body.classList.remove('g-has-preach'); pills(); return; }
    var kind = sc.kind, href = 'affairs.html?present=' + encodeURIComponent(kind) + '&date=' + I.nowParts().date;
    if (p.dataset.href === href && !p.hidden) return;
    SDK.isSiteAdmin().then(function (ok) {
      if (!ok || !BN.cur || BN.cur.kind !== kind) { p.hidden = true; document.body.classList.remove('g-has-preach'); pills(); return; }
      p.href = href; p.dataset.href = href; p.hidden = false; document.body.classList.add('g-has-preach'); pills();
    });
  }
  function tick() {
    var n = I.nowParts(), dow = n.dow, date = n.date, sec = n.hh * 3600 + n.mm * 60 + n.ss;
    var L = sched(), pick = null, sc, i;
    if (dow === 0) applySunday(L, combinedSunday(date));
    var jn = joined(date);
    if (dow === 0) pollEnd();
    var end1 = dow === 0 && endedPart(date, 1);   // 1부가 끝난 날: 1부 '진행 중' 띠는 건너뛰고 2부를 시간 제한 없이 카운트다운
    if (H.svcForce) {
      sc = dow === 0 ? L[3] : L[0];
      pick = { sc: sc, left: H.svcForce === 'soon' ? 25 * 60 : (H.svcForce === 'day' ? 4 * 3600 : 0), live: H.svcForce === 'live', day: H.svcForce === 'day' };
    } else {
      for (i = 0; i < L.length; i++) {
        sc = L[i];
        if (sc.days.indexOf(dow) < 0) continue;
        if (end1 && sc.kind === 'sunday' && sc.part === 1) continue;
        var left = sc.from * 60 - sec;
        if (sc.kind === 'sunday' && sc.part === 1 && !jn && sc.days.length) { var p2 = L[i + 1], l2 = p2.from * 60 - sec; if (l2 > 600 && l2 <= p2.lead * 60) { pick = { sc: p2, left: l2, live: false }; break; } }
        if (sec >= (sc.from - 10) * 60 && sec <= (sc.to + 10) * 60) { pick = { sc: sc, left: left, live: true }; break; }
        if (sc.kind === 'sunday' && sc.part === 2 && !sc.single && jn) continue;
        if ((left > 600 && left <= sc.lead * 60) || (end1 && sc.kind === 'sunday' && sc.part === 2 && left > 600)) { pick = { sc: sc, left: left, live: false }; break; }
      }
    }
    if (!pick) { hideBanner(); return; }
    sc = pick.sc;
    var key = date + '|' + sc.cal;
    if (!H.svcForce && sc.cal) {
      if (BN.okCache[key] === undefined) { BN.okCache[key] = null; SDK.hasSermon(date, sc.cal).then(function (ok) { BN.okCache[key] = ok; tick(); }); }
      if (!BN.okCache[key]) { hideBanner(); return; }
    }
    if (pick.live) { showBanner(sc.kind === 'sunday' ? t('banner.live.sun', { part: pname(sc) }) : t('banner.live', { label: sc.label }), sc.kind === 'sunday' ? t('banner.join.sun', { part: pname(sc) }) : t('banner.open'), 'live', sc, 0); return; }
    var l = pick.left, soon = !(sc.kind === 'sunday' && (sc.part === 1 || sc.single)) || l <= 3600;
    if (pick.day || !soon) { showBanner(t('banner.sunday'), sc.label + ' ' + sc.time, 'day', sc); return; }
    var h = Math.floor(l / 3600), m = Math.floor(l % 3600 / 60), s = l % 60;
    showBanner(t('banner.soon', { label: sc.kind === 'sunday' ? pname(sc) + t('svc.word') : sc.label }), (h ? h + ':' : '') + pad(m) + ':' + pad(s), 'soon', sc, l);
  }
  /* ── 방송실 전체 화면 카운트다운 (2026-10-25 담임목사 "방송실용 전체화면 카운트다운 없나요?") ──
       예배 띠가 떠 있을 때 방송실 담당(교적관리 > 권한 관리의 can_broadcast)·관리자에게만 '방송실 전체화면' 단추가 보인다.
       예배 띠와 같은 시계(BN)를 읽어 화면 가득 큰 글씨로 남은 시간을 보여 준다. Esc 나 ✕ 로 끝낸다 */
  var BC = { el: null, tm: 0, canEnd: false };
  function bcPad(n) { return (n < 10 ? '0' : '') + n; }
  function bcSermon() {
    var sc = BN.cur, n = I.nowParts(); if (!sc || sc.kind !== 'sunday') return '';
    var B = window.BULLETINS; if (!Array.isArray(B)) return '';
    for (var i = 0; i < B.length; i++) if (B[i] && B[i].date === n.date) return (B[i].title ? '«' + B[i].title + '»' : '') + (B[i].scripture ? ' · ' + B[i].scripture : '');
    return '';
  }
  function bcRender() {
    var el = BC.el; if (!el) return;
    var sc = BN.cur, n = I.nowParts(), st = BN.state;
    var eye = sc && sc.kind === 'sunday' ? 'THE LORD’S DAY' : 'TODAY’S WORSHIP';
    var title = sc ? (st === 'live' ? t('bc.live') : st === 'soon' ? t('bc.soon') : st === 'day' ? t('bc.day') : BN.title) : t('bc.none');
    var sub = sc ? (n.m + '월 ' + n.d + '일 · ' + sc.label + ' ' + sc.time) : '';
    var cnt = '';
    if (sc && st === 'soon' && BN.left != null) {
      var l = Math.max(0, BN.left), h = Math.floor(l / 3600), m = Math.floor(l % 3600 / 60), s = l % 60;
      cnt = (h ? '<span><b>' + h + '</b>' + esc(t('bc.h')) + '</span>' : '') + '<span><b>' + bcPad(m) + '</b>' + esc(t('bc.m')) + '</span><span><b>' + bcPad(s) + '</b>' + esc(t('bc.s')) + '</span>';
    }
    el.querySelector('.g-bc-eye').textContent = eye; el.querySelector('.g-bc-title').textContent = title;
    el.querySelector('.g-bc-sub').textContent = sub; el.querySelector('.g-bc-sermon').textContent = bcSermon();
    var c = el.querySelector('.g-bc-count'); c.innerHTML = cnt; c.hidden = !cnt;
    var eb = el.querySelector('.g-bc-end'), em = endMode(sc);   // 전체 화면에서도 1부 종료·종료 취소를 할 수 있다(방송실 담당)
    if (!em || !BC.canEnd) eb.hidden = true; else { eb.hidden = false; if (eb.dataset.armed !== '1') eb.textContent = t(em === 'undo' ? 'end.undo' : 'end.btn'); }
    el.classList.toggle('is-live', st === 'live');
  }
  function bcClose() {
    clearInterval(BC.tm); BC.tm = 0;
    try { if (document.fullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { }
    if (BC.el) { BC.el.remove(); BC.el = null; }
    document.removeEventListener('keydown', bcKey);
  }
  function bcKey(e) { if (e.key === 'Escape') { e.preventDefault(); bcClose(); } }
  function bcOpen() {
    if (BC.el) return;
    var el = document.createElement('div'); el.className = 'g-bc'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', t('bc.btn'));
    el.innerHTML = '<button type="button" class="g-bc-x" aria-label="' + esc(t('bc.close')) + '">✕</button><p class="g-bc-eye"></p><h1 class="g-bc-title"></h1><p class="g-bc-sub"></p><p class="g-bc-sermon"></p><div class="g-bc-count" hidden aria-live="polite"></div><button type="button" class="g-bc-end" hidden></button>';
    document.body.appendChild(el); BC.el = el;
    el.querySelector('.g-bc-x').addEventListener('click', bcClose);
    el.querySelector('.g-bc-end').addEventListener('click', onEnd);
    BC.canEnd = false; canEnd().then(function (ok) { BC.canEnd = ok; bcRender(); });
    document.addEventListener('keydown', bcKey);
    var req = el.requestFullscreen || el.webkitRequestFullscreen;
    try { var p = req ? req.call(el) : null; if (p && p.catch) p.catch(function () { }); } catch (e) { }   // 전체 화면이 안 열려도 화면 가득 채워 보인다(고정 배치)
    document.addEventListener('fullscreenchange', function onFs() { if (!document.fullscreenElement) { document.removeEventListener('fullscreenchange', onFs); if (BC.el) bcClose(); } });
    bcRender(); BC.tm = setInterval(bcRender, 500);
  }
  /* 예배 종료 단추 — 목회자·관리자에게만: 1부가 진행 중일 때 '1부 예배 종료', 종료한 뒤 2부 카운트다운 중이면 '1부 종료 취소' */
  function syncEnd(sc) {
    var b = $('gEnd'); if (!b) return;
    var mode = endMode(sc);
    if (!mode) { b.hidden = true; b.dataset.mode = ''; pills(); return; }
    canEnd().then(function (ok) {
      var still = ok && BN.cur && BN.cur.kind === 'sunday';
      b.hidden = !still; b.dataset.mode = still ? mode : ''; b.classList.toggle('is-undo', mode === 'undo'); if (b.dataset.armed !== '1') b.textContent = t(mode === 'undo' ? 'end.undo' : 'end.btn');
      if (!b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', onEnd); }
      pills();
    });
  }
  function canEnd() { return Promise.all([SDK.canPastor(), SDK.canBroadcast ? SDK.canBroadcast() : false]).then(function (r) { return !!(r[0] || r[1]); }); }   // 목회자 또는 방송실 담당
  function endMode(sc) {   // 지금 눌러야 할 종료 단추의 종류: 'end'(1부 종료) | 'undo'(종료 취소) | ''
    var date = I.nowParts().date;
    if (!(EN.ready && sc && sc.kind === 'sunday' && !sc.single && !H.svcForce)) return '';
    if (sc.part === 1 && BN.state === 'live' && !endedPart(date, 1)) return 'end';
    if (sc.part === 2 && endedPart(date, 1)) return 'undo';
    return '';
  }
  function onEnd(ev) {
    var b = (ev && ev.currentTarget) || $('gEnd'), mode = endMode(BN.cur); if (!mode || EN.busy) return;
    if (mode === 'end' && b.dataset.armed !== '1') {   // 기본 확인창은 전체 화면을 닫아 버려, 단추를 한 번 더 누르게 한다(4초 안에)
      var keep = b.textContent; b.dataset.armed = '1'; b.textContent = t('end.sure'); b.classList.add('is-sure');
      setTimeout(function () { if (b.dataset.armed === '1') { b.dataset.armed = ''; b.classList.remove('is-sure'); b.textContent = keep; } }, 4000);
      return;
    }
    b.dataset.armed = ''; b.classList.remove('is-sure');
    EN.busy = true; b.classList.add('is-busy');
    SDK.worshipEnd(1, mode === 'undo').then(function (r) {
      if (!r || !r.ok) { toast((r && r.error) || t('end.err')); return; }
      EN.state = mode === 'undo' ? null : r.state; EN.at = Date.now();
      toast(t(mode === 'undo' ? 'end.undone' : 'end.done'));
      tick();
    }).catch(function () { toast(t('end.err')); }).then(function () { EN.busy = false; b.classList.remove('is-busy'); syncEnd(BN.cur); });
  }
  function pills() { var b = document.body, p = $('gPreach'), c = $('gBcast'), e = $('gEnd'); b.classList.toggle('g-has-pill', !!((p && !p.hidden) || (c && !c.hidden) || (e && !e.hidden))); }   // 예배 띠 아래 단추 줄이 있으면 그 아래 줄을 내린다
  function syncBcast(sc) {
    var b = $('gBcast'); if (!b) return;
    if (!sc || !SDK.canBroadcast) { b.hidden = true; document.body.classList.remove('g-has-bcast'); pills(); return; }
    SDK.canBroadcast().then(function (ok) { b.hidden = !(ok && BN.cur); var nx = !!(BN.cur && BN.cur.kind === 'sunday' && BN.cur.part === 2 && endedPart(I.nowParts().date, 1) && BN.state === 'soon'); b.textContent = t(nx ? 'bc.btn2' : 'bc.btn').replace(/^(?!📺)/, '📺 '); b.classList.toggle('is-next', nx); document.body.classList.toggle('g-has-bcast', !b.hidden); pills(); if (!b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', bcOpen); } });
  }
  function startBanner(force) {
    H.svcForce = /^(live|soon|day)$/.test(force || '') ? force : '';
    clearInterval(BN.timer); tick(); BN.timer = setInterval(tick, 1000);
  }
  function doAttend(svc) {
    if (!SDK.session()) { toast(t('attend.login')); return; }
    SDK.attend(svc).then(function (j) {
      if (!j) return;
      if (j.ok && !j.already) toast(j.late ? t('attend.ok.late', { svc: svc, min: j.late_min }) : t('attend.ok', { svc: svc }));
      else if (j.ok && j.already) toast(t('attend.already', { svc: svc }));
      else if (j.why === 'member') toast(t('attend.member'));
      if (j.ok) { H.doneKinds[I.nowParts().dow === 0 ? 'worship_sunday' : 'worship_weekday'] = true; renderTodo(); SDK.sync().then(applySync).catch(function () { }); }
    }).catch(function () { });
  }
  function loadOne(src, css) {
    return new Promise(function (res, rej) {
      var base = src.split('?')[0];
      if (css) { if (document.querySelector('link[href^="' + base + '"]')) return res(); var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = src; l.onload = res; l.onerror = rej; document.head.appendChild(l); return; }
      if (document.querySelector('script[src^="' + base + '"]')) return res();
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.body.appendChild(s);
    });
  }
  function loadBundle() {
    if (BN.loading) return BN.loading;
    var p = Promise.all(BUNDLE_CSS.map(function (c) { return loadOne(c, true); }));
    BUNDLE_JS.forEach(function (src) { p = p.then(function () { return loadOne(src, false); }); });
    BN.loading = p.catch(function (e) { BN.loading = null; throw e; });
    return BN.loading;
  }
  function openWorship(kind) {
    var b = $('gBanner'); if (b) b.classList.add('is-busy');
    return loadBundle().then(function () {
      if (b) b.classList.remove('is-busy');
      if (window.WPCWorship && WPCWorship.open) WPCWorship.open(kind); else toast(t('worship.err'));
    }).catch(function () { if (b) b.classList.remove('is-busy'); toast(t('worship.err')); });
  }
  function bindBanner() {
    var b = $('gBanner'); if (!b) return;
    b.addEventListener('click', function (e) {
      e.preventDefault();
      var sc = BN.cur; if (!sc) return;
      var st = b.dataset.state, date = I.nowParts().date;
      if (st === 'live') {
        if (b.dataset.part) { try { localStorage.setItem('ws_joined_' + date, b.dataset.part); } catch (x) { } }
        doAttend(sc.svc);
      }
      openWorship(sc.kind);
    });
  }

  /* ── 하단 바 ── */
  function bindBar() {
    Array.prototype.forEach.call(document.querySelectorAll('#gBar .g-tab[data-tab]'), function (b) {
      b.addEventListener('click', function () {
        var tab = b.getAttribute('data-tab');
        if (tab === 'mine') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
        toast(t('bar.soon', { what: t('bar.' + tab) }));
      });
    });
  }

  /* ── 안내판(gate) ── */
  function showGate(kind, o) {
    o = o || {};
    var g = $('gGate'); if (!g) return;
    $('gGateT').textContent = t('gate.' + kind + '.t'); $('gGateM').textContent = o.msg || t('gate.' + kind + '.m');
    var acts = $('gGateActions'); acts.innerHTML = '';
    function add(tag, cls, text, fn, href) { var b = document.createElement(tag); b.className = 'g-btn ' + cls; b.textContent = text; if (href) b.href = href; else b.type = 'button'; if (fn) b.addEventListener('click', fn); acts.appendChild(b); return b; }
    if (kind === 'login') add('button', 'g-btn-primary', t('gate.login.btn'), function () { var lb = document.getElementById('loginBtnInit') || document.querySelector('#authSlot .auth-btn'); if (lb) lb.click(); else location.href = 'account.html'; });
    if (kind === 'error') add('button', 'g-btn-primary', t('gate.retry'), o.retry);
    if (kind !== 'signing') add('a', 'g-btn-line', t('gate.home'), null, 'home.html?home=1');
    g.hidden = false; $('gRoot').setAttribute('data-mode', 'gate');
  }
  function hideGate() { var g = $('gGate'); if (g) g.hidden = true; $('gRoot').setAttribute('data-mode', 'garden'); }

  /* ── 장면의 내 자리 ── */
  function syncPlot(animate) {
    var st = H.state || {}, me = st.me || {}, g = garden();
    SCENE.setCharacter(me.avatar_key || avatarKeyOf(me.avatar_url) || 'a', { avatarUrl: me.avatar_url, nickname: me.nickname || '' });
    SCENE.setPlant(g.species, g.stage, { animate: !!animate });
    SCENE.setNameplate(g.plant_name || speciesName(g.species), stageName(g.species, g.stage));
  }

  /* ── 동기화 결과 적용 ── */
  function applySync(r) {
    if (!r) return;
    if (r.ok === false) { if (r.why === 'login') showGate('login'); return; }
    if (r.busy && !r.state) return;
    var before = garden();
    if (r.state) { H.state = r.state; SDK.saveState(H.state); }
    var rows = r['new'] || [], today = I.todayStr();
    rows.forEach(function (row) { if (row && row.kind && (!row.at || I.dateStr(new Date(row.at)) === today)) H.doneKinds[row.kind] = true; });
    renderRail();
    var n = Math.min(rows.length, 12);
    rows.slice(0, n).forEach(function (row, i) { setTimeout(function () { SCENE.floatXp(row.xp | 0, '+' + I.fmtNum(row.xp | 0) + ' XP'); }, i * 600); });
    if (r.first && ((r.new_count | 0) || rows.length)) setTimeout(function () { toast(t('sync.first', { n: I.fmtNum((r.new_count | 0) || rows.length), xp: I.fmtNum(r.new_xp | 0) }), 4200); }, 400);
    var after = garden(), delay = n * 600 + 200;
    if (after.plants_done > before.plants_done) setTimeout(function () { toast(t('sync.harvest', { n: I.fmtNum(after.plants_done) }), 4000); }, delay);
    var lb = gardenLevel(before.xp_total), la = gardenLevel(after.xp_total);
    if (before.xp_total > 0 && la.lv > lb.lv) setTimeout(function () {
      toast(la.garden !== lb.garden ? t('me.gardenup', { garden: t('lv.' + la.garden), d: t('lv.' + la.garden + '.d') }) : t('me.levelup', { garden: t('lv.' + la.garden), n: I.fmtNum(la.lv) }), 4600);
    }, delay + 300);
    if (after.species === before.species && after.stage > before.stage) {
      setTimeout(function () {
        SCENE.stageUp(after.species, after.stage).then(function () {
          SCENE.setNameplate(after.plant_name || speciesName(after.species), stageName(after.species, after.stage));
          toast(t('sync.stageup', { name: after.plant_name || speciesName(after.species), stage: stageName(after.species, after.stage) }), 3600);
        });
      }, delay);
    } else if (after.species !== before.species || after.stage !== before.stage) syncPlot(false);
    else SCENE.setNameplate(after.plant_name || speciesName(after.species), stageName(after.species, after.stage));
  }

  /* ── 올리기 ── */
  function init(o) {
    I = o.i18n; SDK = o.sdk; SCENE = o.scene; t = I.t; P = o.params || {};
    I.apply(document);
    ['gmQt', 'gmStore', 'gmPlant', 'gmShop', 'gmStorage', 'gmInvite', 'gmVisit', 'gmGuide', 'gmLearn', 'gmWeather'].forEach(function (id) { if ($(id)) bindModal(id); });
    $('gTalentBtn').addEventListener('click', openStore);
    $('gQtOpen').addEventListener('click', function () { openQt(); });
    $('gmStoreMore').addEventListener('click', loadMore);
    bindOnboarding(); bindBanner(); bindBar(); bindTodoFold(); bindRailToggle(); bindFieldRotate();
    if ($('gFruitBtn')) $('gFruitBtn').addEventListener('click', function () { fruitMode(!FR.on); renderFruitBtn(); });
    if ($('gWaterBtn')) $('gWaterBtn').addEventListener('click', doWater);
    if ($('gShopBtn')) $('gShopBtn').addEventListener('click', function () { if (window.GardenShop) window.GardenShop.open(); });
    if ($('gFarmBtn') && window.GardenFarm) $('gFarmBtn').addEventListener('click', function () { fruitMode(false); renderFruitBtn(); window.GardenFarm.open(); });
  }
  /* 화면 돌리기 — 메인 장면의 밭을 90°씩 돌려 본다(2026-10-23 담임목사). 이 기기에서 기억, 밭이 있을 때만 단추가 보인다 */
  function bindFieldRotate() {
    var b = $('gRotate'); if (!b || !SCENE || !SCENE.rotateField) return;
    document.addEventListener('g:field', function (e) { b.hidden = !(e.detail && e.detail.n > 0); });
    var saved = 0; try { saved = +localStorage.getItem('g_field_rot') || 0; } catch (e) { }
    SCENE.rotateField(saved);
    b.addEventListener('click', function () {
      var n = SCENE.rotateField(SCENE.fieldRot() + 1);
      try { localStorage.setItem('g_field_rot', String(n)); } catch (e) { }
    });
  }
  /* 오늘의 할 일 접기 — 접어 두면 다음에도 접힌 채로(이 기기에 기억) */
  // 오른쪽 메뉴를 오른쪽으로 숨기고 다시 꺼낸다(넓은 화면만). 이 기기에서 기억
  function bindRailToggle() {
    var b = $('gRailTog'), root = $('gRoot'); if (!b || !root) return;
    function set(open, save) {
      root.classList.toggle('is-rail-hidden', !open);
      b.setAttribute('aria-expanded', String(open));
      b.setAttribute('aria-label', t(open ? 'rail.hide' : 'rail.show')); b.title = t(open ? 'rail.hide' : 'rail.show');
      if ($('gRail')) $('gRail').inert = !open;
      if (save) { try { localStorage.setItem('g_rail_open', open ? '1' : '0'); } catch (e) { } }
    }
    var saved = null; try { saved = localStorage.getItem('g_rail_open'); } catch (e) { }
    set(saved !== '0', false);
    b.addEventListener('click', function () { set(b.getAttribute('aria-expanded') !== 'true', true); });
  }
  function bindTodoFold() {
    var b = $('gTodoFold'), body = $('gTodoBody'); if (!b || !body) return;
    function set(open, save) {
      b.setAttribute('aria-expanded', String(open)); body.hidden = !open;
      if (save) { try { localStorage.setItem('g_todo_open', open ? '1' : '0'); } catch (e) { } }
    }
    var saved = null; try { saved = localStorage.getItem('g_todo_open'); } catch (e) { }
    set(saved !== '0', false);
    b.addEventListener('click', function () { set(b.getAttribute('aria-expanded') !== 'true', true); });
  }
  function render(state, o) {
    o = o || {};
    H.state = state; H.offline = !!o.offline;
    hideGate(); renderRail(); syncPlot(false);
  }

  return {
    init: init, render: render, state: function () { return H.state; }, setState: function (s) { H.state = s; },
    gardenLevel: gardenLevel, toast: toast, openModal: openModal, closeModal: closeModal, closeThen: closeThen,openQt: openQt, openStore: openStore, openOnboarding: openOnboarding,
    loadQt: loadQt, loadForms: loadForms, setWeather: setWeather, applySync: applySync, startBanner: startBanner, tickBanner: tick, showGate: showGate, hideGate: hideGate,
    syncPlot: syncPlot, renderTodo: renderTodo, garden: garden, speciesName: speciesName, stageName: stageName,
    todoItems: todoItems, growthInfo: growthInfo, qt: function () { return H.qt || null; }, fruitRefresh: renderFruitBtn, baptTargets: function () { return H.bapt || []; },
    setTalent: setTalent, talentLabel: function () { return H.talentLabel; }, afterWater: afterWater
  };
})();
