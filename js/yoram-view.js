/* yoram-view.js — 요람을 내려받지 않고 그 자리에서 넘겨 본다 (2026-12-28 담임목사 "바로 임베드 해서 볼 수 있게 하세요")
 *  · js/meeting-docs.js 가 부른다: WPCYoram.mount(칸, { url, headers, size, title }) → { destroy }
 *  · 휴대폰 브라우저는 PDF 를 쪽 안에 보여 주지 못하는 일이 많아, pdf.js 로 한 쪽씩 그려 보인다(이미 쓰는 것과 같은 판).
 *  · 넓은 화면은 두 쪽씩(표지는 한 쪽), 좁은 화면은 한 쪽씩. 옆으로 밀기 · 화살표 키 · 단추 · 막대로 넘기고, 크게 · 전체 화면으로 본다.
 *  · 파일은 비공개 보관함에서 로그인한 사람의 권한으로 읽는다. 권한이 없으면 서버가 막는다.
 *  · 강의실 QT 학교 교재도 이것으로 본다(js/qt-school.js): 이름 what(기본 '요람을'), 펼 쪽 at, 넘길 때 부르는 onPage, guard 는 길게 누르기·오른쪽 단추 메뉴와 인쇄를 막는다.
 */
window.WPCYoram = (function () {
  'use strict';
  var CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/', ZOOM = [1, 1.5, 2.1, 2.8], libP = null;
  function lib() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!libP) libP = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = CDN + 'pdf.min.js';
      s.onload = function () { if (window.pdfjsLib) ok(window.pdfjsLib); else no(new Error('pdf.js')); };
      s.onerror = function () { libP = null; s.remove(); no(new Error('pdf.js')); };
      document.head.appendChild(s);
    });
    return libP;
  }
  function mount(el, o) {
    var doc = null, task = null, dead = false, at = 1, zoom = 0, full = false, turn = 0, jobs = [], cache = {}, wide = 0, texts = {}, what = o.what || '요람을';
    el.innerHTML = '<div class="yv" role="group" tabindex="0"><p class="yv-wait" role="status">' + what + ' 펴는 중입니다…</p>' +
      '<div class="yv-stage" hidden><div class="yv-pages"></div></div>' +
      '<div class="yv-bar" hidden><button type="button" class="yv-b" data-a="prev" aria-label="앞 쪽">‹ 앞</button><span class="yv-no" aria-live="polite"></span><button type="button" class="yv-b" data-a="next" aria-label="다음 쪽">다음 ›</button>' +
      '<input type="range" class="yv-range" min="1" step="1" aria-label="쪽 고르기"><span class="yv-tools"><button type="button" class="yv-b" data-a="out" aria-label="작게 보기">작게</button><button type="button" class="yv-b" data-a="in" aria-label="크게 보기">크게</button><button type="button" class="yv-b" data-a="full">전체 화면</button></span></div></div>';
    var box = el.firstChild, wait = box.querySelector('.yv-wait'), stage = box.querySelector('.yv-stage'), pages = box.querySelector('.yv-pages'), bar = box.querySelector('.yv-bar'), no = box.querySelector('.yv-no'), range = box.querySelector('.yv-range');
    box.setAttribute('aria-label', o.title || '요람');
    if (o.guard) { box.classList.add('yv-guard'); box.addEventListener('contextmenu', function (e) { e.preventDefault(); }); }
    function btn(a) { return box.querySelector('[data-a=' + a + ']'); }
    function two() { return stage.clientWidth >= 820; }
    /* 지금 펼친 쪽: 표지는 혼자, 그 뒤로는 책처럼 짝수 쪽이 왼쪽 */
    function spread(n) {
      if (!two() || n === 1) return [n];
      var l = n % 2 ? n - 1 : n; return l + 1 <= doc.numPages ? [l, l + 1] : [l];
    }
    function clean() { jobs.forEach(function (j) { j.cancel(); }); jobs = []; }
    function draw(n, w, me) {   /* 한 쪽을 그 너비로 그린 그림판 — 앞뒤로 넘길 때 다시 쓰도록 조금 남겨 둔다 */
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5), key = n + '@' + Math.round(w * dpr);
      if (cache[key]) return Promise.resolve(cache[key]);
      return doc.getPage(n).then(function (p) {
        if (me !== turn) return null;
        var v = p.getViewport({ scale: 1 }), s = Math.min(w * dpr / v.width, 3600 / v.height), vp = p.getViewport({ scale: s }), c = document.createElement('canvas');   // 휴대폰의 그림판 크기 한계를 넘지 않게
        c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        var j = p.render({ canvasContext: c.getContext('2d'), viewport: vp }); jobs.push(j);
        return j.promise.then(function () {
          jobs = jobs.filter(function (x) { return x !== j; });
          var ks = Object.keys(cache); if (ks.length >= 8) { cache[ks[0]].width = 0; delete cache[ks[0]]; }
          c.setAttribute('role', 'img'); c.setAttribute('aria-label', n + '쪽'); cache[key] = c; return c;
        }, function (e) { if (e && e.name === 'RenderingCancelledException') return null; throw e; });
      });
    }
    function textOf(n) {   /* 화면 읽기 프로그램이 읽을 글 */
      if (!texts[n]) texts[n] = doc.getPage(n).then(function (p) { return p.getTextContent(); }).then(function (t) { return t.items.map(function (i) { return i.str + (i.hasEOL ? '\n' : ''); }).join(''); });
      return texts[n];
    }
    function size(ns, ratio) {
      var gap = 0, w = (stage.clientWidth - gap) / ns.length, h = full ? stage.clientHeight : Math.max(420, Math.min(window.innerHeight * 0.86, 1000));
      if (full || two()) w = Math.min(w, h * ratio);
      return Math.floor(w * ZOOM[zoom]);
    }
    function show(n, dir) {
      if (dead || !doc) return;
      at = Math.max(1, Math.min(doc.numPages, n));
      var ns = spread(at), me = ++turn; at = ns[0]; clean();
      no.textContent = (ns.length > 1 ? ns[0] + '–' + ns[1] : ns[0]) + ' / ' + doc.numPages; range.value = at; range.setAttribute('aria-valuetext', no.textContent);
      if (o.onPage) o.onPage(at);
      btn('prev').disabled = at === 1; btn('next').disabled = ns[ns.length - 1] === doc.numPages;
      btn('out').disabled = zoom === 0; btn('in').disabled = zoom === ZOOM.length - 1;
      wide = stage.clientWidth;
      doc.getPage(ns[0]).then(function (p) {
        var v = p.getViewport({ scale: 1 }), w = size(ns, v.width / v.height);
        return Promise.all(ns.map(function (k) { return draw(k, w, me); })).then(function (cs) {
          if (me !== turn || dead || cs.some(function (c) { return !c; })) return;
          pages.innerHTML = ''; pages.className = 'yv-pages' + (ns.length > 1 ? ' two' : '') + (dir ? ' go' + (dir > 0 ? 'n' : 'p') : '');
          cs.forEach(function (c, i) {
            c.style.width = w + 'px'; var f = document.createElement('div'); f.className = 'yv-page'; f.appendChild(c);
            var t = document.createElement('div'); t.className = 'yv-text'; f.appendChild(t); pages.appendChild(f);
            textOf(ns[i]).then(function (s) { t.textContent = s; }).catch(function () { });
          });
          if (dir) { stage.scrollTop = 0; stage.scrollLeft = 0; }
          var nx = ns[ns.length - 1] + 1; if (nx <= doc.numPages) spread(nx).forEach(function (k) { draw(k, w, me).catch(function () { }); });   // 다음 장을 미리
        });
      }).catch(function () { if (me === turn && !dead) { pages.innerHTML = '<p class="yv-wait">이 쪽을 그리지 못했습니다. 다시 넘겨 주십시오.</p>'; } });
    }
    function step(d) { var ns = spread(at), n = d > 0 ? ns[ns.length - 1] + 1 : at - 1; if (n >= 1 && n <= doc.numPages) show(n, d); }
    function setFull(on) {
      if (full === on) return; full = on;
      box.classList.toggle('full', on); document.documentElement.classList.toggle('yv-lock', on); btn('full').textContent = on ? '닫기' : '전체 화면';
      if (on) history.pushState({ yv: 1 }, ''); show(at); box.focus({ preventScroll: true });
    }
    function pop() { if (full) setFull(false); }
    function closeFull() { if (history.state && history.state.yv) history.back(); else setFull(false); }
    function resize() { if (doc && Math.abs(stage.clientWidth - wide) > 4) { cache = {}; show(at); } }   // 휴대폰 주소창이 접히며 높이만 바뀔 때는 다시 그리지 않는다
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b || !doc) return; var a = b.dataset.a;
      if (a === 'prev') step(-1); else if (a === 'next') step(1);
      else if (a === 'full') { if (full) closeFull(); else setFull(true); }
      else { zoom = Math.max(0, Math.min(ZOOM.length - 1, zoom + (a === 'in' ? 1 : -1))); show(at); }
    });
    range.addEventListener('input', function () { no.textContent = range.value + ' / ' + doc.numPages; });
    range.addEventListener('change', function () { show(+range.value, 1); });
    box.addEventListener('keydown', function (e) {
      if (!doc || e.target === range) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); step(1); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
      else if (e.key === 'Escape' && full) closeFull();
    });
    var x0 = null, y0 = 0;
    stage.addEventListener('touchstart', function (e) { x0 = e.touches.length === 1 && zoom === 0 && !(window.visualViewport && visualViewport.scale > 1.05) ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      if (x0 === null) return; var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    }, { passive: true });
    window.addEventListener('resize', resize); window.addEventListener('popstate', pop);
    function open() {
      wait.hidden = false; wait.textContent = what + ' 펴는 중입니다…';
      lib().then(function (L) {
        if (dead) return;
        L.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js';
        task = L.getDocument({ url: o.url, httpHeaders: o.headers || {}, disableRange: true, isEvalSupported: false, cMapUrl: CDN + 'cmaps/', cMapPacked: true });
        task.onProgress = function (p) { var all = p.total || o.size; if (all && !doc) wait.textContent = what + ' 펴는 중입니다… ' + Math.min(99, Math.round(p.loaded / all * 100)) + '%'; };
        return task.promise.then(function (d) {
          if (dead) return; doc = d; range.max = d.numPages; wait.hidden = true; stage.hidden = false; bar.hidden = false; show(o.at || 1);
        });
      }).catch(function () {
        if (dead) return; wait.innerHTML = what + ' 펴지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주십시오. <button type="button" class="yv-b">다시 펴기</button>';
        wait.querySelector('button').onclick = open;
      });
    }
    open();
    return { destroy: function () { dead = true; turn++; clean(); if (full) { document.documentElement.classList.remove('yv-lock'); } window.removeEventListener('resize', resize); window.removeEventListener('popstate', pop); if (task) task.destroy(); el.innerHTML = ''; } };
  }
  return { mount: mount };
})();
