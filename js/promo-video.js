/* promo-video.js — 첫 화면(index.html · home.html) 홍보 영상 팝업 (2026-12-27 담임목사 요청: QT 학교 홍보 영상을 첫 화면에서 자동재생)
 *  · 영상 바꾸는 법: video/qt-school-promo.mp4(세로 9:16, 720×1280 으로 줄여 10MB 안쪽) · images/promo/qt-school.jpg 를 같은 이름으로 덮어쓰고, 아래 SET 의 ?v= 와 두 html 의 promo-video.js?v= 를 올린다
 *    줄이기: ffmpeg -i 원본.mp4 -vf scale=720:1280 -c:v libx264 -crf 25 -pix_fmt yuv420p -g 48 -c:a aac -b:a 96k -movflags +faststart video/qt-school-promo.mp4
 *  · 내리는 법: SET 의 video 를 비운다(그러면 아무것도 하지 않는다)
 *  · 먼저 소리와 함께 재생해 보고(「소리 끄기」로 끈다), 브라우저가 소리 나는 자동재생을 막으면 소리 없이 재생하면서 영상 가운데에 「소리 켜기」를 크게 띄운다 — 영상 아무 데나 누르면 처음부터 소리와 함께 나온다 (2026-12-27 담임목사 요청). 자동재생이 아예 막힌 기기(절전 등)에서는 「재생」 단추가 보인다
 *  · 표지와 영상이 실제로 열릴 때만 띄운다 — 파일이 없거나 끊기면 빈 창이 뜨지 않는다
 *  · 「1주일간 보지 않기」(7일)나 「다시 보지 않기」를 누르기 전까지는 들어올 때마다 · 새로고침할 때마다 뜨고, 영상은 끝나면 처음부터 되풀이한다. 「닫기」는 그때만 닫는다 (2026-12-27 담임목사 요청 — 전에는 닫으면 그날은 뜨지 않았다). 목소리 등만 바꾼 새 파일에도 '보지 않기'는 이어지고, SET 의 id 를 바꾸면(다른 홍보) 새로 뜬다
 *  · 뜨지 않는 때: 주소에 ?… · #… 가 붙어 들어왔을 때(새로고침은 # 가 있어도 뜬다. 알림 · 로그인 복귀 · 방송실 등), 다른 창이 열려 있을 때, 예배 중이거나 곧 시작할 때, 글을 쓰고 있을 때
 */
console.log('[promo-video.js] v20270103pv8');

(function () {
  'use strict';
  var SET = window.WPC_PROMO || {
    id: 'qt-school-2',
    video: 'video/qt-school-promo2.mp4?v=20270103a',
    poster: 'images/promo/qt-school2.jpg?v=20270103a',
    end: '2027-01-10',      // 이날부터는 저절로 뜨지 않는다(영상에 '수강신청 1월 9일까지'가 나온다). 비우면 계속
    title: 'QT 학교 홍보 영상',
    link: 'classroom.html#qt',      // 비우면 단추가 없다
    linkText: '수강신청하기'
  };
  var KEY = 'wpc_promo', WAIT = 30000, NEVER = -1;      // WAIT: 이 안에 준비되지 않으면 이번에는 띄우지 않는다(ms)
  if (!SET.video || !SET.poster || (SET.end && day(0) >= SET.end)) return;
  if ((location.search && !/^\?(source=pwa|home=1)$/.test(location.search)) || (location.hash.length > 1 && (!reloaded() || /=/.test(location.hash)))) return;

  function reloaded() { try { return performance.getEntriesByType('navigation')[0].type === 'reload'; } catch (e) { return false; } }
  function day(n) { return new Date(Date.now() + 9 * 3600000 + n * 86400000).toISOString().slice(0, 10); }      // 한국 날짜, n일 뒤
  function seen() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); return !!s && s.id === SET.id && s.until > day(0) && s.until !== '2026-12-28'; } catch (e) { return false; }      // 2026-12-28: 첫날 「닫기」만 눌러도 하루 막던 옛 기록 — 무시한다
  }
  function remember(days) { try { localStorage.setItem(KEY, JSON.stringify({ id: SET.id, until: days === NEVER ? '9999' : day(days) })); } catch (e) { } }      // until: 이날부터 다시 뜬다
  if (seen()) return;

  function shown(el) { return !!el && el.getClientRects().length > 0; }
  function busy() {
    var b = document.body, a = document.activeElement;
    if (document.hidden || document.fullscreenElement || document.webkitFullscreenElement) return true;
    if (/\b(ws-open|hw-fs-body|menu-lock)\b/.test(b.className) || b.style.overflow === 'hidden') return true;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
    return Array.prototype.some.call(document.querySelectorAll('.modal, .ra-back, .ig-viewer, .hw-btns .hw-btn'), shown);
  }

  var CSS =
    'html.pv-lock{overflow:hidden}' +
    '.pv{--pv-ctl:136px;position:fixed;inset:0;z-index:8000;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(17,17,17,.78);font-family:inherit;word-break:keep-all}' +
    '.pv:focus{outline:0}.pv.has-link{--pv-ctl:192px}.pv *{box-sizing:border-box}.pv [hidden]{display:none!important}' +
    '.pv-box{width:min(100%,400px,calc((100vh - var(--pv-ctl))*9/16));width:min(100%,400px,calc((100dvh - var(--pv-ctl))*9/16));min-width:min(100%,232px);background:#111;color:#fff;border-radius:2px;overflow:hidden}' +
    '.pv-stage{position:relative;aspect-ratio:9/16;max-height:calc(100vh - var(--pv-ctl));max-height:calc(100dvh - var(--pv-ctl));width:100%;background:#000}' +
    '.pv-stage video{display:block;width:100%;height:100%;object-fit:contain}' +
    '.pv-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-height:52px;padding:0 26px;border:0;border-radius:2px;background:#fff;color:#111;font:inherit;font-size:1rem;font-weight:700;cursor:pointer}' +
    '.pv-row{display:flex;gap:8px;padding:10px 10px 0}' +
    '.pv-btn{flex:1 1 0;display:flex;align-items:center;justify-content:center;min-height:46px;padding:0 8px;border:1px solid #fff;border-radius:2px;background:transparent;color:#fff;font:inherit;font-size:.96rem;font-weight:700;text-decoration:none;cursor:pointer;white-space:nowrap}' +
    '.pv-btn.on,.pv a.pv-btn{background:#fff;color:#111}' +
    '.pv-later{padding:0 10px;gap:4px}.pv-later button{flex:1 1 auto;padding:0;white-space:nowrap;min-height:44px;border:0;background:none;color:#D9D8D5;font:inherit;font-size:.84rem;text-decoration:underline;text-underline-offset:3px;cursor:pointer}' +
    '.pv button:focus-visible,.pv a:focus-visible{outline:3px solid #E9B44C;outline-offset:-3px}';

  var still = false;      // 움직임 줄이기 · 데이터 절약: 저절로 틀지 않고 표지와 「재생」만
  try { still = matchMedia('(prefers-reduced-motion: reduce)').matches || !!(navigator.connection && navigator.connection.saveData); } catch (e) { }

  function prepare() {
    var v = document.createElement('video'), img = new Image(), t0 = Date.now(), dead = false, poster = false, meta = false, box = null, back = null;
    v.playsInline = true;
    v.loop = true;      // 닫을 때까지 되풀이
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.setAttribute('aria-label', SET.title);
    v.preload = still ? 'metadata' : 'auto';
    v.addEventListener('loadedmetadata', function () { meta = true; });
    v.addEventListener('error', function () { dead = true; if (box) close(0); });      // 띄운 뒤 끊겨도 빈 창을 남기지 않는다(본 것으로 치지 않는다)
    img.onload = function () { poster = true; };
    img.onerror = function () { dead = true; };
    img.src = SET.poster; v.poster = SET.poster; v.src = SET.video; v.load();

    var tm = setInterval(function () {
      if (document.hidden) { t0 = Date.now(); return; }      // 보이지 않는 동안은 기다리는 시간에 넣지 않는다
      if (dead || seen()) { clearInterval(tm); v.removeAttribute('src'); return; }
      if (poster && meta && !busy()) { clearInterval(tm); open(); return; }
      if (Date.now() - t0 > WAIT) { clearInterval(tm); v.removeAttribute('src'); v.load(); }
    }, 250);

    function open() {
      var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      back = document.activeElement;
      box = document.createElement('div'); box.className = 'pv';
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', SET.title);
      box.innerHTML = '<div class="pv-box"><div class="pv-stage"><button type="button" class="pv-play" hidden>재생</button><button type="button" class="pv-play pv-loud" hidden>소리 켜기</button></div>' +
        '<div class="pv-row"><button type="button" class="pv-btn pv-sound">소리 끄기</button><button type="button" class="pv-btn pv-close">닫기</button></div>' +
        '<div class="pv-row pv-more" hidden><a class="pv-btn"></a></div>' +
        '<div class="pv-row pv-later"><button type="button" class="pv-week">1주일간 보지 않기</button><button type="button" class="pv-never">다시 보지 않기</button></div></div>';
      var stage = box.querySelector('.pv-stage'), play = box.querySelector('.pv-play'), sound = box.querySelector('.pv-sound'), loud = box.querySelector('.pv-loud'), quiet = false;      // quiet: 브라우저가 막아서 소리 없이 튼 것(사람이 끈 것이 아님)
      stage.insertBefore(v, play);
      if (SET.link) { var a = box.querySelector('.pv-more a'); a.href = SET.link; a.textContent = SET.linkText; box.querySelector('.pv-more').hidden = false; box.classList.add('has-link'); }

      function label() { sound.textContent = v.muted ? '소리 켜기' : '소리 끄기'; sound.classList.toggle('on', v.muted); }
      function stuck() { if (box && v.paused) { play.textContent = '재생'; play.hidden = false; loud.hidden = true; } }
      function start() {
        var p = v.play();
        if (p && p.catch) p.catch(function (e) {
          if (!box) return;
          if (v.muted || !e || e.name !== 'NotAllowedError') { stuck(); return; }
          v.muted = quiet = true; label(); loud.hidden = false;      // 소리 나는 자동재생을 막는 브라우저 — 소리 없이 틀고 크게 알린다
          p = v.play(); if (p && p.catch) p.catch(stuck);
        });
      }
      function soundOn() {      // 누른 순간에만 부른다(브라우저가 이때는 소리를 허락한다)
        v.muted = quiet = false; label();
        if (!loud.hidden) { loud.hidden = true; if (v.currentTime < 15) v.currentTime = 0; }      // 소리 없이 시작했으면 처음부터 들려준다
        if (v.paused) { play.hidden = true; start(); }
      }
      v.addEventListener('playing', function () { play.hidden = true; });
      play.addEventListener('click', function (e) { e.stopPropagation(); play.hidden = true; if (still || quiet) { still = quiet = false; v.muted = false; label(); } start(); });
      stage.addEventListener('click', function () { if (!loud.hidden) soundOn(); });
      sound.addEventListener('click', function () { if (v.muted) soundOn(); else { v.muted = true; label(); } });
      box.querySelector('.pv-close').addEventListener('click', function () { close(0); });
      box.querySelector('.pv-week').addEventListener('click', function () { close(7); });
      box.querySelector('.pv-never').addEventListener('click', function () { close(NEVER); });
      box.addEventListener('click', function (e) { if (e.target === box) close(0); });
      document.addEventListener('keydown', keys, true);
      document.addEventListener('visibilitychange', hide);
      document.documentElement.classList.add('pv-lock');
      document.body.appendChild(box);
      box.tabIndex = -1; box.focus({ preventScroll: true });
      if (still) play.hidden = false; else start();
    }
    var paused = false;
    function hide() {      // 다른 앱 · 탭으로 가면 멈추고 돌아오면 잇는다
      if (document.hidden) { paused = !v.paused; v.pause(); } else if (paused) { paused = false; v.play().catch(function () { box.querySelector('.pv-play').hidden = false; }); }
    }
    function keys(e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(0); return; }
      if (e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(box.querySelectorAll('button, a[href]'), shown), i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
    function close(days) {      // 며칠 동안 띄우지 않을지. 0 = 이번만 닫음(기억하지 않음)
      if (!box) return;
      if (days) remember(days);
      document.removeEventListener('keydown', keys, true);
      document.removeEventListener('visibilitychange', hide);
      document.documentElement.classList.remove('pv-lock');
      box.remove(); box = null;
      v.pause(); v.removeAttribute('src'); v.load();      // 내려받기도 그친다
      if (back && back.focus && back !== document.body) back.focus({ preventScroll: true });
    }
  }
  if (document.readyState === 'complete') prepare(); else window.addEventListener('load', prepare);
  window.addEventListener('pageshow', function (e) { if (e.persisted && !seen() && !document.querySelector('.pv')) prepare(); });      // 다른 화면에서 뒤로 돌아왔을 때(새로 읽지 않는 브라우저)
})();
