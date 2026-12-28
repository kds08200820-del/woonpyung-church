/* back-guard.js — '뒤로 가기'를 누르면 화면 밖으로 나가지 않고 한 단계만 돌아가게 (2026-12-28 담임목사 요청)
 *  · 까닭: 창(영상 · 글 · 신청서 · 메뉴)을 열어도 주소가 그대로라, 뒤로 가기를 누르면 브라우저가 창이 아니라 화면을 떠났다.
 *  · 하는 일: 화면을 덮는 창이 열리면 방문 기록을 한 칸 쌓고, 뒤로 가기가 오면 그 창의 「닫기」를 대신 누른다.
 *    창마다 따로 적을 것이 없다 — 화면 전체를 덮은 고정 요소(z-index 100 이상)나 <dialog> 를 스스로 알아본다.
 *    닫기 단추(닫기 · × · data-…close · aria-label="닫기") → 바탕 누르기 → Esc → 「취소」 차례로 닫는다.
 *  · 스스로 기록을 쌓는 창(ModalNav · pushBackClose · garden3d 등)은 건드리지 않는다: 창이 뜨는 때에 pushState 가 있었으면 그 창은 맡은 곳이 있는 것이다.
 *  · 창을 「닫기」로 닫으면 쌓아 둔 칸이 남는다. 조금 뒤에 거두고, 못 거두었으면(다른 화면으로 가는 중 등) 뒤로 가기 때 그냥 지나친다.
 *  · 아무것도 만지기 전에 저절로 뜬 창(홍보 영상)은 크롬이 쌓은 칸을 무시한다 → 그때는 CloseWatcher 로 받는다.
 *  · 탭처럼 창이 아닌 단계는 WPCBack.step(되돌리는 함수) 로 쌓는다(재정 · 교적 · 대시보드의 탭).
 *  · js/layout.js 가 모든 화면에서 부른다. index.html 은 직접 부른다.
 */
console.log('[back-guard.js] v20261228bg1');

(function () {
  'use strict';
  if (window.WPCBack || !window.history || !history.pushState) return;

  var recs = {}, seq = 0, pre = Date.now().toString(36) + '-';
  var foreign = false, eating = false, leaving = 0, closing = null, watcher = null, timer = 0, tidyT = 0;
  var managed = new WeakSet();      // 스스로 뒤로 가기를 다루는 창
  var nav = window.navigation && window.navigation.currentEntry ? window.navigation : null;
  var FOREIGN = ['modal', '_wpcModal', '_ctModal', 'dashQt', 'dcs', 'g3d', 'yv'];      // 다른 파일이 쌓는 칸의 표시
  var push0 = history.pushState, rep0 = history.replaceState;

  // 새로고침하거나 다른 화면에서 돌아왔을 때: 창은 사라졌는데 칸만 남아 있으면 지나칠 칸으로 적는다
  var st0 = history.state;
  if (st0 && typeof st0 === 'object' && FOREIGN.some(function (k) { return st0[k]; })) rep0.call(history, tag('old'), '');
  var cur = history.state, curIdx = idx(), curUrl = location.href;

  function tag(id) { return Object.assign({}, history.state, { wpcBG: id }); }      // 있던 표시(강의실의 지나온 화면 등)는 그대로 둔다
  function idx() { return nav && nav.currentEntry ? nav.currentEntry.index : -1; }
  function mark() { cur = history.state; curIdx = idx(); curUrl = location.href; }
  function top() { return cur && cur.wpcBG ? cur.wpcBG : ''; }
  function touched() { var u = navigator.userActivation; return !u || u.hasBeenActive; }

  history.pushState = function (s) {
    var r = push0.apply(history, arguments);
    if (s && typeof s === 'object') { foreign = true; soon(); }
    mark(); return r;
  };
  history.replaceState = function () { var r = rep0.apply(history, arguments); mark(); return r; };
  function push(rec) {
    var id = pre + (++seq);
    recs[id] = rec;
    push0.call(history, tag(id), '');
    mark();
  }

  /* ── 지금 화면을 덮고 있는 창(위에 있는 것부터) ── */
  function covers() {
    var W = document.documentElement.clientWidth, H = window.innerHeight, out = [];
    document.elementsFromPoint(W / 2, H / 2).forEach(function (el) {
      if (el === document.body || el === document.documentElement) return;
      if (el.tagName === 'DIALOG') { if (el.open && modal(el)) out.push(el); return; }
      var cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || !(parseInt(cs.zIndex, 10) >= 100)) return;
      var r = el.getBoundingClientRect();
      if (r.width >= W * .9 && r.height >= H * .9) out.push(el);
    });
    return out.filter(function (el) { return !out.some(function (o) { return o !== el && o.contains(el); }); });
  }
  function modal(d) { try { return d.matches(':modal'); } catch (e) { return true; } }
  function alive(el) { return !!el && el.isConnected && covers().indexOf(el) >= 0; }
  function recOf(el) { for (var k in recs) if (recs[k].el === el) return recs[k]; return null; }

  function soon() { if (!timer) timer = setTimeout(scan, 60); }
  function scan() {
    timer = 0;
    if (document.hidden || document.prerendering || document.fullscreenElement || document.webkitFullscreenElement || eating) return;
    var list = covers(), had = foreign, t = recs[top()];
    foreign = false;
    for (var k in recs) if (recs[k].el && list.indexOf(recs[k].el) < 0) { recs[k].el = null; recs[k].dead = true; }
    var fresh = list.filter(function (el) { return !managed.has(el) && !recOf(el) && el !== closing; }).reverse();      // 아래 창부터 쌓는다
    seen.forEach(function (el) { if (list.indexOf(el) < 0) managed.delete(el); });
    seen = list;
    if (had) { fresh.forEach(function (el) { managed.add(el); }); fresh = []; }
    var auto = null;
    fresh.forEach(function (el) {
      if (!touched() && window.CloseWatcher && nav) { auto = el; return; }      // 아직 아무것도 만지지 않았다 — 처음 만지면 다시 와서 쌓는다
      t = recs[top()];
      if (t && t.dead) { t.dead = false; t.el = el; }      // 앞 창이 남긴 칸을 이어 쓴다
      else if (top() === 'old') { recs.old = { el: el }; }
      else push({ el: el });
    });
    watch(auto);
    tidy();
  }
  var seen = [];

  function watch(el) {
    if (watcher && watcher.el === el) return;
    if (watcher) { var w = watcher; watcher = null; w.w.destroy(); }
    if (!el || el.tagName === 'DIALOG') return;
    try {
      var c = new window.CloseWatcher();
      watcher = { el: el, w: c };
      c.onclose = function () { if (!watcher || watcher.w !== c) return; watcher = null; if (alive(el)) shut(el); };
    } catch (e) { watcher = null; }
  }

  /* 닫힌 창이 남긴 칸을 거둔다. 다른 화면으로 가는 중에 부르면 그 이동이 취소되므로, 이동을 알 수 있는 브라우저에서만 한다 */
  function idle() { var r = recs[top()]; return !!top() && (!r || r.dead) && top() !== 'old'; }
  function tidy() {
    clearTimeout(tidyT);
    if (!nav || !idle()) return;
    tidyT = setTimeout(function () {
      if (!idle() || eating || Date.now() < leaving || document.hidden) return;
      eating = true; history.back();
      setTimeout(function () { if (eating) { eating = false; soon(); } }, 1000);
    }, 350);
  }
  if (nav) nav.addEventListener('navigate', function (e) {
    if (!e.destination.sameDocument && !e.downloadRequest) leaving = Date.now() + 15000;
  });
  window.addEventListener('pageshow', function () { leaving = 0; eating = false; mark(); soon(); });

  /* ── 창 닫기 ── */
  function shown(b) { return !b.disabled && b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden'; }
  function closeBtn(el) {
    var all = Array.prototype.slice.call(el.querySelectorAll('button, a, [role="button"], [aria-label], [class*="close"], [data-close]')).filter(shown);
    function by(f) { return all.filter(f)[0]; }
    function word(b) { return (b.textContent || '').trim(); }
    return by(function (b) { return b.tagName === 'BUTTON' && (/(^|\s)\S*-?close(\s|$)/i.test(b.className) || Object.keys(b.dataset).some(function (k) { return /close$/i.test(k); })); }) ||
      by(function (b) { return /^(닫기|창 닫기)$/.test((b.getAttribute('aria-label') || '').trim()); }) ||
      by(function (b) { return /^(닫기|[✕×✖xX]|[✕×✖] ?닫기|창 닫기|← ?닫기)$/.test(word(b)); }) ||
      by(function (b) { return Object.keys(b.dataset).some(function (k) { return /close$/i.test(k); }); });
  }
  function look(el) { return el.isConnected + el.className + el.hidden + el.style.cssText; }
  function shut(el) {      // 닫을 길이 있었으면 true
    var b;
    closing = el;
    setTimeout(function () { closing = null; soon(); }, 700);      // 「저장하지 않고 닫을까요?」에서 취소했으면 창이 그대로다 → 칸을 다시 쌓는다
    if (el.tagName === 'DIALOG') { el.close(); return true; }
    b = closeBtn(el);
    if (b) { b.click(); return true; }
    var was = look(el);      // 서서히 사라지는 창은 아직 보이므로 모양이 바뀌었는지로 안다
    function done() { return look(el) !== was || !alive(el); }
    el.click();
    if (done()) return true;
    (document.activeElement && el.contains(document.activeElement) ? document.activeElement : document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    if (done()) return true;
    b = Array.prototype.filter.call(el.querySelectorAll('button'), function (x) { return shown(x) && /^(취소|나가기)$/.test(x.textContent.trim()); })[0];
    if (b) { b.click(); return true; }
    managed.add(el);      // 닫을 수 없는 창(작업 중 알림 등) — 붙들지 않는다
    return false;
  }

  /* ── 뒤로 가기 ── 다른 파일의 popstate 보다 먼저 받아야 한다: js/layout.js 가 첫 자리를 잡아 두고 여기로 넘긴다 */
  function onPop(e) {
    var id = top(), i0 = curIdx, u0 = curUrl;
    mark();
    if (!id) return;
    var gone = i0 >= 0 && curIdx >= 0 ? i0 - curIdx : (location.href === u0 ? 1 : -1);      // 몇 칸 뒤로 갔는가(음수 = 앞으로)
    if (gone !== 1) { eating = false; return; }
    e.stopImmediatePropagation();
    var r = recs[id]; delete recs[id];
    if (eating) { eating = false; soon(); return; }
    if (r && r.step) { r.step(); return; }
    if (r && r.el && alive(r.el)) { if (shut(r.el)) return; }
    history.back();      // 남은 칸이었다 — 한 칸 더
  }
  if (window.__wpcBackPop === null) window.__wpcBackPop = onPop; else window.addEventListener('popstate', onPop);
  window.addEventListener('hashchange', mark);

  /* 설치한 앱이 알림 · 링크로 안쪽 화면부터 열렸을 때: 뒤로 가면 앱이 꺼지지 않고 첫 화면으로 */
  function seed() {
    var alone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (!alone || history.length !== 1 || history.state || /\/(index\.html|home\.html|garden\.html)?$/.test(location.pathname)) return;
    if (document.referrer.indexOf(location.origin + '/') === 0) return;      // 사이트 안에서 연 새 창은 닫히면 된다
    push({ step: function () { location.replace('home.html'); } });
  }

  window.WPCBack = {
    step: function (fn) { push({ step: fn }); }      // 탭을 옮긴 뒤 부른다. 뒤로 가면 fn 을 한 번 부른다
  };

  function start() {
    new MutationObserver(soon).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'style', 'open'] });
    ['pointerup', 'keyup'].forEach(function (ev) { document.addEventListener(ev, soon, true); });
    ['transitionend', 'animationend', 'fullscreenchange', 'webkitfullscreenchange', 'visibilitychange'].forEach(function (ev) { document.addEventListener(ev, soon); });
    document.addEventListener('pointerup', function () { setTimeout(seed, 0); }, { once: true, capture: true });
    soon();
  }
  if (document.prerendering) document.addEventListener('prerenderingchange', function () { mark(); start(); }, { once: true });
  else start();
})();
