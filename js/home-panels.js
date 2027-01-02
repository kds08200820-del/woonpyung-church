/* home-panels.js — 홈 첫 화면 아래 칸: 최근 사진(3초마다 한 장) · 나의 나무 · 나의 대시보드 요약 (2026-12-24 담임목사)
 *  · 사진: album_feed 에서 최근에 올라온 사진 12장(영상 · 링크 글은 뺀다). 마우스를 올리거나 「멈춤」을 누르면 선다.
 *  · 요약: 로그인한 본인 것만 읽는다(관리자는 남의 것도 읽을 수 있어 user_id 로 꼭 거른다). 헌금은 첫 화면에 내보이지 않는다.
 */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sess() {
    try {
      var s = JSON.parse(localStorage.getItem('sb-' + new URL(window.SUPABASE_URL).hostname.split('.')[0] + '-auth-token') || 'null');
      return s && s.currentSession ? s.currentSession : s;
    } catch (e) { return null; }
  }
  function api(path, body) {
    var s = sess(), h = { apikey: window.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' };
    if (s && s.access_token) h.Authorization = 'Bearer ' + s.access_token;
    return fetch(window.SUPABASE_URL + '/rest/v1/' + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  if (!window.SUPABASE_URL) return;

  /* ── 최근 사진 ── */
  (function () {
    var box = $('h8Shots'); if (!box) return;
    var im = box.querySelectorAll('img'), btn = $('h8Pause'), list = [], at = -1, front = 0, stop = false, over = false, busy = false;
    function show(n) {
      if (busy || !list.length) return;
      busy = true;
      var p = list[n], next = im[1 - front], pre = new Image();
      function skip() { list.splice(n, 1); at = n - 1; busy = false; }   // 열리지 않는 사진은 뺀다
      pre.onload = function () {
        next.src = p.url; next.classList.add('on'); im[front].classList.remove('on'); front = 1 - front; at = n; busy = false;
        $('h8ShotT').textContent = (p.title || p.caption || p.category || '우리들 소식').trim();
        var d = String(p.event_date || p.created_at || '').slice(0, 10).split('-');
        $('h8ShotD').textContent = d.length === 3 ? d[0] + '년 ' + Number(d[1]) + '월 ' + Number(d[2]) + '일' : '';
      };
      pre.onerror = skip; pre.src = p.url;
    }
    api('album_feed?select=*&order=created_at.desc&limit=40').then(function (rows) {
      list = (rows || []).filter(function (p) { return /^https?:/.test(p.url || '') && !p.link_url && !/\.(mp4|m4v|webm|mov|ogv)(\?|#|$)/i.test(String(p.key || p.url)); }).slice(0, 12);
      if (!list.length) return;
      show(0); btn.hidden = list.length < 2;
      setInterval(function () { if (!stop && !over && !document.hidden && list.length > 1) show((at + 1) % list.length); }, 3000);
    }).catch(function () { /* 처음 사진 그대로 */ });
    btn.onclick = function () { stop = !stop; btn.textContent = stop ? '재생' : '멈춤'; };
    if (window.matchMedia && matchMedia('(hover: hover)').matches) { box.onmouseenter = function () { over = true; }; box.onmouseleave = function () { over = false; }; }
  })();

  /* ── 나의 요약 ── */
  var KIND = { offering: '헌금위원', guide: '안내위원', parking: '주차 · 사찰', prayer: '대표기도' };
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function sum() {
    var el = $('h8Sum'); if (!el) return;
    var s = sess(), uid = s && s.user && s.user.id;
    if (!uid) {
      el.innerHTML = '<p class="h8-wait">로그인하시면 오늘의 묵상, 성경읽기, 예배 출석, 다음 봉사를 여기서 한눈에 봅니다.</p><button type="button" class="h8-login">로그인</button>';
      el.querySelector('button').onclick = function () { var m = $('authModal'); if (m) { m.hidden = false; document.body.style.overflow = 'hidden'; } else location.href = 'dashboard.html'; };
      return;
    }
    var n = new Date(), y = n.getFullYear(), ym = y + '-' + p2(n.getMonth() + 1), today = ym + '-' + p2(n.getDate()), none = function () { return null; };
    Promise.all([
      api('qt_checks?select=check_date&user_id=eq.' + uid + '&check_date=gte.' + ym + '-01').catch(none),
      api('bible_reading?select=day_no&user_id=eq.' + uid + '&limit=400').catch(none),
      api('member_links?select=member_key&user_id=eq.' + uid).then(function (m) {
        var k = m && m[0] && m[0].member_key; if (!k) return null;
        return api('attendance?select=att_date,service&member_key=eq.' + encodeURIComponent(k) + '&att_date=gte.' + y + '-01-01&limit=1000');
      }).catch(none),
      api('rpc/my_worship_duties', {}).catch(none)
    ]).then(function (r) {
      var out = [];
      function row(label, val, bar) { out.push('<a href="dashboard.html"><span><i>' + label + '</i><b>' + esc(val) + '</b></span>' + (bar == null ? '' : '<span class="h8-bar"><u style="width:' + bar + '%"></u></span>') + '</a>'); }
      if (r[0]) {
        var ds = r[0].map(function (x) { return x.check_date; });
        row('오늘의 묵상', ds.indexOf(today) >= 0 ? '아멘 했습니다' : '아직 안 했습니다');
        row('이번 달 묵상', ds.filter(function (d, i) { return ds.indexOf(d) === i && d <= today; }).length + '일');
      }
      if (r[1]) row('성경읽기 365', r[1].length + '일째', Math.min(100, Math.round(r[1].length / 365 * 100)));
      if (r[2]) row('올해 주일예배', Object.keys(r[2].reduce(function (o, a) { if (/^주일/.test(a.service || '') && a.service !== '주일학교') o[a.att_date] = 1; return o; }, {})).length + '번');
      var next = r[3] && (r[3].annual || []).filter(function (x) { return x.kind === 'offering' || x.kind === 'guide' ? x.date.slice(0, 7) >= ym : x.date >= today; })[0];
      if (next) row('다음 봉사', (/offering|guide/.test(next.kind) ? Number(next.date.slice(5, 7)) + '월' : Number(next.date.slice(5, 7)) + '월 ' + Number(next.date.slice(8, 10)) + '일') + ' ' + (KIND[next.kind] || '봉사'));
      el.innerHTML = out.length ? out.join('') : '<p class="h8-wait">요약을 불러오지 못했습니다. <a href="dashboard.html" style="display:inline;border:0;text-decoration:underline">대시보드 열기</a></p>';
    });
  }
  /* ── 나의 나무 ── 정원에 심은 사람에게는 그 나무를 자란 만큼, 아니면(로그인 전 · 심기 전 · 못 읽음) 올리브나무 그대로 (2026-12-27 담임목사) */
  var STAGE = ['씨앗', '싹', '어린 나무', '자란 나무', '꽃', '열매'], first = null, turn = 0;
  function tree() {
    var box = $('hpPlant'), im = box && box.querySelector('img'), lb = document.querySelector('.h8-tree .h8-label'); if (!im || !lb) return;
    var b = lb.querySelector('b'), sp = lb.querySelector('span'), s = sess(), uid = s && s.user && s.user.id, me = ++turn;
    if (!first) first = { src: im.getAttribute('src'), name: b.textContent, sub: sp.textContent };
    function put(v) {
      if (im.getAttribute('src') === v.src) { b.textContent = v.name; sp.textContent = v.sub; return; }
      var pre = new Image();
      pre.onload = function () { if (me === turn) { im.src = v.src; b.textContent = v.name; sp.textContent = v.sub; } };   // 그림이 없으면 있던 그대로
      pre.src = v.src;
    }
    if (!uid) { put(first); return; }
    try { var c = JSON.parse(localStorage.getItem('h8_tree') || 'null'); if (c && c.uid === uid) put(c.v); } catch (e) { }   // 지난번 본 나무를 먼저
    api('rpc/garden_state', { p_church: 'woonpyung' }).then(function (r) {
      var g = r && r.garden; if (me !== turn) return;
      if (!g || !g.chosen_at || !/^[a-z-]+$/.test(g.species || '')) { put(first); return; }
      var n = Math.max(0, Math.min(5, g.stage | 0)), kind = (g.species_name && g.species_name.ko) || '나의 나무';
      var v = { src: 'images/garden/default/plants/' + g.species + '-' + n + '.webp', name: g.plant_name || kind, sub: (g.plant_name && g.plant_name !== kind ? kind + ' · ' : '') + STAGE[n] };
      put(v); try { localStorage.setItem('h8_tree', JSON.stringify({ uid: uid, v: v })); } catch (e) { }
    }).catch(function () { });
  }
  /* ── QT 학교 수강신청 ── 신청을 받는 동안만 정원 칸에 보인다. 신청한 뒤에는 신청 상태를 본다 (2026-12-27 담임목사) */
  function school() {
    var el = $('hpGS'); if (!el) return;
    api('rpc/qts_state', {}).then(function (q) {
      var r = q && q.run;
      el.hidden = !(r && r.applying);
      if (el.hidden) return;
      var m = String(r.apply_to || '').match(/^\d+-(\d+)-(\d+)/);
      $('hpGSL').textContent = (r.title || 'QT 학교') + (r.cohort ? ' ' + r.cohort : '');
      $('hpGST').textContent = q.status === 'active' ? '수강하고 있습니다' : q.status ? '신청했습니다' : m ? +m[1] + '월 ' + +m[2] + '일까지 신청' : '수강생을 모집합니다';
      $('hpGSB').textContent = q.status ? '들어가기 →' : '수강신청하기 →';
    }).catch(function () { });
  }
  /* ── 기부금영수증 신청 ── 상반기에는 지난해, 하반기에는 올해 헌금(js/tax-request.js 와 같다). 이미 신청했으면 그렇게 보인다 (2026-12-28 담임목사) */
  function tax() {
    var t = $('hpGTT'), b = $('hpGTB'); if (!t || !b) return;
    var n = new Date(), fy = n.getFullYear() - (n.getMonth() < 6 ? 1 : 0), s = sess(), uid = s && s.user && s.user.id;
    function put(done) { t.textContent = fy + '년 ' + (done ? '신청했습니다' : '연말정산용'); b.textContent = done ? '확인하기 →' : '신청하기 →'; }
    put(false);
    if (uid) api('tax_requests?select=id&user_id=eq.' + uid + '&fy=eq.' + fy + '&limit=1').then(function (r) { if (r && r.length) put(true); }).catch(function () { });
  }
  /* ── 성경 놀이터 ── 정회원에게만. 게임 목록은 js/layout.js 의 WPC_GAMES 한 곳에 (2027-01-02 담임목사, 가안 「무지개 동산」) */
  function play() {
    var el = $('hpPlay'); if (!el) return;
    if (!window.wpcPlay || !sess()) { el.hidden = true; return; }
    window.wpcPlay().then(function (ok) {
      if (!ok || !sess()) { el.hidden = true; return; }
      if (!el.firstChild) {
        var f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Jua&display=swap'; document.head.appendChild(f);
        el.innerHTML = '<div class="pg-hd"><h3 aria-label="성경 놀이터">' + ['성', '경', '놀', '이', '터'].map(function (c) { return '<span aria-hidden="true">' + c + '</span>'; }).join('') + '</h3><p lang="en">Bible Playground</p>' +
          '<img src="images/ssgame/boy_cheer.webp" alt=""><img src="images/ssgame/girl_cheer.webp" alt=""></div><div class="pg-ls">' +
          (window.WPC_GAMES || []).map(function (g) {
            return '<a href="' + esc(g.href) + '"><span class="pg-ic" style="background:' + esc(g.color) + '"><img src="' + esc(g.img) + '" alt=""></span><span class="pg-tx"><b>' + esc(g.label) + '</b><small>' + esc(g.note) + '</small></span><span class="pg-go">놀기</span></a>';
          }).join('') + '<div class="pg-soon"><i aria-hidden="true">?</i>다음 게임도 곧 와요</div></div>';
      }
      el.hidden = false;
    });
  }
  sum(); tree(); school(); tax(); play();
  var was = !!sess();
  setInterval(function () { var now = !!sess(); if (now !== was) { was = now; sum(); tree(); school(); tax(); play(); } }, 2000);   // 이 화면에서 로그인 · 로그아웃하면 다시 그린다
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { sum(); tree(); } });
})();
