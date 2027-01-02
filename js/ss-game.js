/* ss-game.js — 주일학교 말씀 게임: 지도 · 단계 · 결과 · 말씀 카드 · 달란트 (2027-01-02 담임목사 지시)
 * 로그인한 정회원 · 교사단 · 관리자만(서버 ss_game_home 이 막는다). 관리자가 열기 전에는 관리자만 본다.
 * 어린이를 고르면 별 · 카드 · 달란트가 서버에 쌓이고, '그냥 하기'는 이 기기에만 남는다(달란트 없음).
 * 이번 주 미션: 게임마다 2단계 이상을 별 2개 이상 — 한 주에 한 번 지급(supabase/20270102_1300_ss_word_game.sql).
 * 콘솔: [ss-game.js] v20270102bk1 */
console.log('[ss-game.js] v20270102bk1');
(function () {
  'use strict';
  var app = document.getElementById('app'), G = window.SSG, img = G.img, PEOPLE = G.PEOPLE;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var DEV = window.APP_ENV === 'development' ? (window.__ssg = {}) : null;
  var INFO = {
    pairs: { t: '말씀 짝꿍', d: '인물과 이야기의 짝을 찾아요', im: 'p_noah', c: '#F2994A', s: ['네 쌍', '여섯 쌍', '여덟 쌍', '열 쌍', '카드가 움직여요'], how: '카드를 두 장씩 뒤집어 짝을 찾아요. 연속으로 맞히면 시간이 늘어나요.' },
    lamps: { t: '열두 등불', d: '제자들의 불빛 차례를 기억해요', im: 'd0', c: '#5B6BE0', s: ['등불 넷', '등불 여섯', '등불 아홉', '더 길게', '열두 제자'], how: '불이 켜진 차례대로 눌러요. 하나씩 길어져요.' },
    books: { t: '말씀 책장', d: '성경을 차례대로 꽂아요', im: 'ez_cheer', c: '#2E9C8A', s: ['모세오경', '역사서', '시가서와 대선지서', '소선지서', '신약 27권'], how: '성경의 차례를 익힌 다음, 다음 책을 눌러 책장에 꽂아요.' },
    wall: { t: '느헤미야 성벽 쌓기', d: '돌을 딱 맞춰 높이 쌓아요', im: 'neh_cheer', c: '#B98643', s: ['6단', '8단', '훼방꾼 등장', '12단', '완성의 날 15단'], how: '움직이는 돌을 눌러 내려놓아요. 딱 맞으면 돌이 넓어져요.' },
    david: { t: '다윗의 물맷돌', d: '양을 지키고 골리앗과 맞서요', im: 'd_cheer', c: '#3E9E4F', s: ['항아리 맞히기', '양을 지켜라', '빠른 사자들', '바람 부는 들판', '골리앗'], how: '화면을 당겼다 놓으면 돌이 날아가요. 돌을 아끼면 별이 많아요.' }
  };
  var IDS = Object.keys(INFO), RANK = [[0, '새싹 양'], [8, '꼬마 목동'], [20, '등불지기'], [35, '성벽 지킴이'], [52, '물맷돌 용사'], [68, '말씀 박사'], [75, '말씀 챔피언']], GOAL = 100;
  var H = null, who = null, playing = null, busy = false;

  /* ── 로그인 · 서버 ── (js/garden/sdk.js 와 같은 방식) */
  var SB = String(window.SUPABASE_URL || '').replace(/\/$/, ''), AK = window.SUPABASE_ANON_KEY || '';
  var KEY = ''; try { KEY = 'sb-' + new URL(SB).hostname.split('.')[0] + '-auth-token'; } catch (e) { }
  function sess() { try { var s = JSON.parse(localStorage.getItem(KEY)); s = s && s.currentSession || s; return s && s.access_token ? s : null; } catch (e) { return null; } }
  var refreshing = null;
  function refresh() {
    if (refreshing) return refreshing;
    var st = null, cur; try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) { } cur = st && (st.currentSession || st);
    if (!cur || !cur.refresh_token) return Promise.reject(new Error('login'));
    refreshing = fetch(SB + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: AK, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: cur.refresh_token }) })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.access_token) throw new Error('login');
        cur.access_token = d.access_token; cur.refresh_token = d.refresh_token || cur.refresh_token; if (d.expires_at) cur.expires_at = d.expires_at; if (d.user) cur.user = d.user;
        localStorage.setItem(KEY, JSON.stringify(st));
      });
    refreshing.then(function () { refreshing = null; }, function () { refreshing = null; }); return refreshing;
  }
  function rpc(name, args, again) {
    var s = sess(); if (!s) return Promise.reject(Object.assign(new Error('login'), { status: 401 }));
    return fetch(SB + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: AK, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) }).then(function (r) {
      if (r.status === 401 && !again) return refresh().then(function () { return rpc(name, args, true); });
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } if (!r.ok) throw Object.assign(new Error(j && j.message || '연결이 잘 되지 않아요'), { status: r.status, code: j && j.code }); return j; });
    });
  }

  /* ── 소리 ── 음원 없이 그 자리에서 만든다 */
  var AC = null, mute = false; try { mute = localStorage.getItem('ssg_mute') === '1'; } catch (e) { }
  function tone(f, at, len, type, vol) {
    var o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + at; o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .16, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + len + .02); return o;
  }
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
  function snd(k, n) {
    if (mute) return; try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      var hz = function (s) { return 392 * Math.pow(2, s / 12); };
      if (k === 'tap') tone(620, 0, .08, 'sine', .1); else if (k === 'flip') tone(480, 0, .07, 'sine', .1);
      else if (k === 'good') { var b = SCALE[Math.min((n || 1) - 1, 8)]; tone(hz(b), 0, .16); tone(hz(b + 4), .07, .16); tone(hz(b + 7), .14, .26); }
      else if (k === 'bad') { tone(210, 0, .16, 'sine', .16); tone(160, .11, .22, 'sine', .16); }
      else if (k === 'lamp') tone(hz(SCALE[(n || 0) % 12] - 5), 0, .34, 'triangle', .2);
      else if (k === 'stone') tone(130, 0, .12, 'square', .07); else if (k === 'throw') tone(300, 0, .22, 'sine', .12).frequency.exponentialRampToValueAtTime(900, AC.currentTime + .2);
      else if (k === 'star') tone(hz(12 + (n || 0) * 4), 0, .4, 'triangle', .2);
      else if (k === 'win') [0, 4, 7, 12, 7, 12, 16].forEach(function (s, i) { tone(hz(s), i * .11, .3, 'triangle', .17); });
      else if (k === 'coin') { tone(988, 0, .09, 'square', .06); tone(1319, .08, .34, 'square', .06); }
    } catch (e) { }
  }

  /* ── 지금 하는 사람의 별 · 카드 ── */
  function local() { try { return JSON.parse(localStorage.getItem('ssg_local')) || {}; } catch (e) { return {}; } }
  function me() {
    if (who != null && H.players[who]) return H.players[who];
    var l = local(); return { name: '그냥 하기', guest: true, stars: l.stars || {}, cards: l.cards || [], done: [], earned: 0 };
  }
  function call(p) { return esc(p.name) + (p.title ? ' ' + esc(p.title) + '님' : ''); }   // 어른은 '○○○ 권사님'처럼 부른다
  function starOf(p, g, s) { return (p.stars[g] || {})[s] || 0; }
  function sum(p) { return IDS.reduce(function (a, g) { for (var s = 1; s <= 5; s++) a += starOf(p, g, s); return a; }, 0); }
  function rank(n) { var r = RANK[0]; RANK.forEach(function (x) { if (n >= x[0]) r = x; }); return r[1]; }
  function nextRank(n) { for (var i = 0; i < RANK.length; i++) if (RANK[i][0] > n) return RANK[i]; return null; }
  function gameOf(id) { return (H.games || []).filter(function (g) { return g.id === id; })[0] || { amount: 0, active: true }; }
  function stars(n, cls) { var h = ''; for (var i = 1; i <= 3; i++) h += '<i class="sg-star' + (i <= n ? ' on' : '') + '"></i>'; return '<span class="sg-stars ' + (cls || '') + '" role="img" aria-label="별 ' + n + '개">' + h + '</span>'; }

  /* ── 뒤로 가기 ── (2027-01-02 담임목사 "뒤로 가기 버튼이 없어")
     화면의 '뒤로' 단추와 휴대폰의 뒤로 가기가 똑같이 한 단계만 돌아간다: 게임 · 단계 창 · 결과 · 사람 고르기 → 지도 → 들어온 곳.
     지도가 아닌 화면에 있는 동안만 방문 기록을 한 칸 쌓아 두고, 지도로 돌아오면 그 칸을 거둔다. */
  var BACK = '<span aria-hidden="true">‹</span>뒤로';
  var inner = null, pushed = !!(history.state && history.state.ssg), taking = false;   // inner: 지금 화면에서 뒤로 갈 때 할 일(지도면 null)
  try { history.scrollRestoration = 'manual'; } catch (e) { }
  function trail() {
    if (taking) return; var need = !!(inner || document.querySelector('.sg-over'));
    if (need && !pushed) { history.pushState({ ssg: 1 }, ''); pushed = true; } else if (!need && pushed) { taking = true; history.back(); }
  }
  function step() {
    var d = document.querySelector('.sg-over');
    if (d && d._leave) d._leave(); else if (d && d.querySelector('.x')) close(); else if (d) { close(); map(); } else if (inner) inner();
  }
  addEventListener('popstate', function (e) { var mine = taking; taking = false; pushed = !!(e.state && e.state.ssg); if (!mine && !pushed) step(); trail(); });
  function leave(e) {   // 지도에서 뒤로: 홈페이지에서 들어왔으면 보던 자리로, 아니면 첫 화면으로
    if (pushed || taking || history.length < 2 || document.referrer.indexOf(location.origin + '/') !== 0) return;
    e.preventDefault(); history.back();
  }

  function message(t, d, btn) {
    app.innerHTML = '<main class="sg-msg"><img src="' + img('ez') + '" alt=""><h1>' + t + '</h1><p>' + d + '</p>' + (btn || '') + '<a class="sg-btn line" href="home.html">홈페이지로</a></main>';
  }
  function load() {
    if (!sess()) return message('로그인이 필요해요', '말씀 게임은 로그인한 정회원만 할 수 있습니다. 홈페이지에서 로그인한 뒤 다시 들어와 주세요.');
    return rpc('ss_game_home').then(function (h) {
      if (!h.open && !h.admin) return message('곧 열려요!', '말씀 게임을 준비하고 있습니다. 조금만 기다려 주세요.');
      H = h; H.players = h.players || [];
      var s = null; try { s = sessionStorage.getItem('ssg_who2'); } catch (e) { }
      if (s === 'guest' || !H.players.length) { who = null; map(); } else if (s != null && H.players[+s]) { who = +s; map(); }
      else if (H.players.length === 1 && H.players[0].self) pick(0); else choose();
    }).catch(function (e) {
      if (e.status === 401 || e.message === 'login') return message('로그인이 필요해요', '로그인 시간이 지났습니다. 홈페이지에서 다시 로그인해 주세요.');
      if (e.status === 403 || e.code === '42501') return message('정회원만 할 수 있어요', '교적과 이어진 정회원 계정으로 로그인하면 말씀 게임을 할 수 있습니다.');
      message('연결이 잘 되지 않아요', '잠시 뒤에 다시 열어 주세요.', '<button type="button" class="sg-btn" onclick="location.reload()">다시 열기</button>');
    });
  }
  function pick(i) { who = i; try { sessionStorage.setItem('ssg_who2', i == null ? 'guest' : i); } catch (e) { } map(); }
  function choose(from) {
    inner = from ? map : null;
    app.innerHTML = '<main class="sg-who"><a href="home.html" class="sg-back">' + BACK + '</a><h1>말씀 게임</h1><p>누가 할까요?</p><div class="who-list">' + H.players.map(function (p, i) {
      return '<button type="button" data-i="' + i + '"><img src="' + img(p.title ? 'sheep' : i % 2 ? 'girl_cheer' : 'boy_cheer') + '" alt=""><b>' + call(p) + '</b><small>별 ' + sum(p) + '개 · ' + rank(sum(p)) + '</small></button>';
    }).join('') + '</div><button type="button" class="sg-btn line" data-i="g">기록 없이 해 보기</button></main>';
    app.querySelector('.sg-back').onclick = function (e) { if (from) { e.preventDefault(); snd('tap'); map(); } else leave(e); };
    trail();
    app.firstChild.onclick = function (e) { var b = e.target.closest('[data-i]'); if (b) { snd('tap'); pick(b.dataset.i === 'g' ? null : +b.dataset.i); } };
  }

  /* ── 지도(첫 화면) ── */
  function map() {
    playing = null; inner = null; var p = me(), n = sum(p), nx = nextRank(n), tog = Math.min(GOAL, H.together || 0);
    app.innerHTML = '<main class="sg-map"><header class="sg-top"><a href="home.html" class="sg-back">' + BACK + '</a><h1>말씀 게임</h1><button type="button" class="sg-ic" id="sgMute" aria-label="소리 켜고 끄기">' + (mute ? '🔇' : '🔊') + '</button></header>' +
      (H.admin && !H.open ? '<div class="sg-admin"><b>지금은 관리자에게만 보입니다.</b> 확인하신 뒤 열어 주세요. 열기 전에는 달란트가 나가지 않습니다.<button type="button" class="sg-btn" id="sgOpen">정회원에게 열기</button></div>' : '') +
      '<section class="sg-me"><img src="' + img(p.cards.length ? 'p_' + p.cards[p.cards.length - 1] : 'sheep') + '" alt=""><div><b>' + call(p) + '</b><span class="rk">' + rank(n) + '</span>' +
      '<div class="bar"><i style="width:' + n / 75 * 100 + '%"></i></div><small>별 ' + n + ' / 75' + (nx ? ' · 「' + nx[1] + '」까지 ' + (nx[0] - n) + '개' : ' · 모두 모았어요!') + '</small></div>' +
      (H.players.length ? '<button type="button" class="sg-btn mini" id="sgWho">바꾸기</button>' : '') + '</section>' +
      (p.guest ? '' : !p.gets ? '<section class="sg-week"><h2>이번 주 말씀 미션 <b>' + p.done.length + ' / 5</b></h2><div class="stamps">' + IDS.map(function (g) { var d = p.done.indexOf(g) >= 0; return '<span class="' + (d ? 'on' : '') + '"><img src="' + img(INFO[g].im) + '" alt=""><small>' + (d ? '해냈어요' : '도전!') + '</small></span>'; }).join('') + '</div><p>게임마다 2단계 이상을 별 2개 이상으로 마치면 도장이 찍혀요. 별 2개 이상이면 「나의 신앙정원」 나무도 자라요.</p></section>' : '<section class="sg-week"><h2>이번 주 말씀 미션 <b>' + p.earned + ' / ' + H.week_max + ' 달란트</b></h2><div class="stamps">' + IDS.map(function (g) { var d = p.done.indexOf(g) >= 0; return '<span class="' + (d ? 'on' : '') + '"><img src="' + img(INFO[g].im) + '" alt=""><small>' + (d ? '받았어요' : '+' + gameOf(g).amount) + '</small></span>'; }).join('') + '</div><p>게임마다 2단계 이상을 별 2개 이상으로 마치면 한 주에 한 번 받아요.</p></section>') +
      (p.guest ? '' : p.clear ? '<button type="button" class="sg-clear on" id="sgCert"><img src="' + img('crown') + '" alt=""><span><b>말씀 게임 완주!</b><small>눌러서 완주 상장을 보세요</small></span><u>상장 보기</u></button>' :
        '<div class="sg-clear"><img src="' + img('crown') + '" alt=""><span><b>다 깨면 완주 상장' + (H.clear_amount && p.gets ? ' + ' + H.clear_amount + '달란트' : '') + '</b><small>' + (left(p) ? '다섯 게임 5단계까지 · 앞으로 ' + left(p) + '단계' : '다 깼어요! 한 판 더 마치면 상장이 나와요') + '</small></span></div>') +
      '<section class="sg-places">' + IDS.map(function (g, i) {
        var f = INFO[g], got = 0, lv = 1; for (var s = 1; s <= 5; s++) { got += starOf(p, g, s); if (starOf(p, g, s) && s < 5) lv = s + 1; }
        var off = !gameOf(g).active; return '<button type="button" class="place" data-g="' + g + '" style="--c:' + f.c + '"' + (off ? ' disabled' : '') + '><em>' + (i + 1) + '</em><img src="' + img(f.im) + '" alt=""><span><b>' + f.t + '</b><small>' + (off ? '지금은 쉬는 중이에요' : f.d) + '</small><u>' + lv + '단계 · 별 ' + got + ' / 15</u></span>' + (p.done.indexOf(g) >= 0 ? '<strong>미션 완료</strong>' : '') + '</button>';
      }).join('') + '</section>' +
      '<section class="sg-cards"><h2>말씀 카드 <b>' + p.cards.length + ' / ' + PEOPLE.length + '</b></h2><p>게임을 마치고 문제를 맞히면 한 장씩 모여요.</p><div>' + PEOPLE.map(function (c) { var h = p.cards.indexOf(c.id) >= 0; return h ? '<button type="button" data-c="' + c.id + '"><img src="' + img('p_' + c.id) + '" alt="" loading="lazy"><b>' + c.n + '</b></button>' : '<span aria-label="아직 못 모은 카드">?</span>'; }).join('') + '</div></section>' +
      '<section class="sg-tog"><h2>우리 교회가 함께 쌓는 성벽</h2><div class="bricks" role="img" aria-label="이번 주 별 ' + (H.together || 0) + '개">' + Array(20).fill(0).map(function (_, i) { return '<i class="' + (tog >= (i + 1) * GOAL / 20 ? 'on' : '') + '"></i>'; }).join('') + '</div><p>' + (tog >= GOAL ? '이번 주 성벽을 완성했어요! 모은 별 ' + H.together + '개' : '이번 주에 모두가 모은 별 ' + (H.together || 0) + '개 · 완성까지 ' + (GOAL - tog) + '개') + '</p></section>' +
      (H.teacher ? '<details class="sg-teach"><summary>교사 설정</summary><p>게임마다 줄 달란트와 쉬기를 정합니다. 한 어린이가 한 주에 받는 달란트는 모두 더해 ' + H.week_max + '개까지입니다. 잘못 나간 달란트는 대시보드의 어린이 달란트에서 지우면 됩니다.</p>' + H.games.map(function (g) { return '<label data-g="' + g.id + '"><span>' + esc(g.title) + '</span><input type="number" min="0" max="50" value="' + g.amount + '" aria-label="' + esc(g.title) + ' 달란트"><span class="ck"><input type="checkbox"' + (g.active ? ' checked' : '') + '> 켜기</span></label>'; }).join('') + '<button type="button" class="sg-btn mini" id="sgSave">저장</button>' + (H.admin && H.open ? ' <button type="button" class="sg-btn mini line" id="sgClose">정회원에게 닫기</button>' : '') + '</details>' : '') +
      '<footer>운평장로교회 주일학교<br>그림: newlifesong의 말씀 게임을 허락받아 각색했습니다 (newlifejazz.kr)<br>성경 구절: 개역개정</footer></main>';
    var $ = function (i) { return document.getElementById(i); }, m = app.firstChild;
    m.querySelector('.sg-back').onclick = leave; trail();
    $('sgMute').onclick = function () { mute = !mute; try { localStorage.setItem('ssg_mute', mute ? '1' : '0'); } catch (e) { } this.textContent = mute ? '🔇' : '🔊'; snd('tap'); };
    if ($('sgCert')) $('sgCert').onclick = function () { snd('tap'); cert(p); };
    if ($('sgWho')) $('sgWho').onclick = function () { snd('tap'); choose(true); scrollTo(0, 0); };
    function open(v) { return function () { var b = this; b.disabled = true; rpc('ss_game_open', { p_open: v }).then(function () { H.open = v; map(); toast(v ? '정회원에게 열었습니다' : '닫았습니다. 지금은 관리자만 봅니다'); }).catch(function (e) { b.disabled = false; toast(e.message); }); }; }
    if ($('sgOpen')) $('sgOpen').onclick = open(true); if ($('sgClose')) $('sgClose').onclick = open(false);
    if ($('sgSave')) $('sgSave').onclick = function () {
      var b = this; b.disabled = true; Promise.all([].map.call(m.querySelectorAll('.sg-teach label'), function (l) { var i = l.querySelectorAll('input'), g = gameOf(l.dataset.g), a = +i[0].value, on = i[1].checked; return rpc('ss_game_set', { p_game: g.id, p_amount: a, p_active: on }).then(function () { g.amount = a; g.active = on; }); }))
        .then(function () { map(); toast('저장했습니다'); }).catch(function (e) { b.disabled = false; toast(e.message); });
    };
    m.querySelector('.sg-places').onclick = function (e) { var b = e.target.closest('[data-g]'); if (b) { snd('tap'); stage(b.dataset.g); } };
    m.querySelector('.sg-cards').onclick = function (e) { var b = e.target.closest('[data-c]'); if (b) { snd('tap'); card(PEOPLE.filter(function (c) { return c.id === b.dataset.c; })[0]); } };
  }
  /* ── 겹쳐 뜨는 창 ── */
  function sheet(html, cls, keep) {
    close(); var d = document.createElement('div'), back = document.activeElement; d.className = 'sg-over'; d.innerHTML = '<div class="sg-sheet ' + (cls || '') + '" role="dialog" aria-modal="true">' + (keep ? '' : '<button type="button" class="x" aria-label="닫기">×</button>') + html + '</div>'; document.body.appendChild(d); document.body.classList.add('lock');
    d._back = back; if (!keep) { d.onclick = function (e) { if (e.target === d || e.target.closest('.x')) close(); }; }
    var f = d.querySelector('.sg-btn,.x,button'); if (f) f.focus({ preventScroll: true }); trail(); return d;
  }
  function close() { var d = document.querySelector('.sg-over'); if (d) { d.remove(); document.body.classList.remove('lock'); if (d._back && d._back.isConnected) d._back.focus({ preventScroll: true }); trail(); } }
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.querySelector('.sg-over .x')) close(); });
  var tt = 0; function toast(t) { var e = document.getElementById('sgToast') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'sgToast' })); e.setAttribute('role', 'status'); e.textContent = t; e.className = 'on'; clearTimeout(tt); tt = setTimeout(function () { e.className = ''; }, 2000); }
  function card(c, isNew) { return sheet('<div class="bigcard">' + (isNew ? '<p class="new">새 말씀 카드!</p>' : '') + '<img src="' + img('p_' + c.id) + '" alt=""><h2>' + c.n + '</h2><p>' + c.fact + '</p><blockquote>' + c.v + '<cite>' + c.r + '</cite></blockquote>' + (isNew ? '<button type="button" class="sg-btn big" id="cOk">좋아요</button>' : '') + '</div>', '', isNew); }

  /* ── 완주 상장 ── 그림 한 장으로 그려 보여 주고, 저장할 수 있게 한다 */
  function cert(p) {
    var W = 1000, Ht = 1400, cv = document.createElement('canvas'), x = cv.getContext('2d'), dt = String(p.clear.at).split('-'); cv.width = W; cv.height = Ht;
    var pic = function (n) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = img(n); }); };
    var d = sheet('<div class="cert"><h2>완주 상장</h2><div class="cv" aria-busy="true"></div><a class="sg-btn big" id="ceSave" download="말씀게임-완주상장.png">사진으로 저장</a></div>');
    Promise.all([pic('crown'), pic('boy_cheer'), pic('girl_cheer'), pic('star'), document.fonts ? document.fonts.load('40px Jua', p.name + (p.title || '') + '완주 상장 위 사람은 성경 놀이터 말씀 게임 다섯 개를 끝까지 모두 마쳤기에 이 상장을 주어 칭찬합니다. 주의 말씀은 내 발에 등이요 내 길에 빛이니이다 시편 0123456789: 년월일 운평장로교회 주일학교').catch(function () { }) : 0]).then(function (I) {
      var put = function (i, cx, by, h) { if (i) { var w = h * i.naturalWidth / i.naturalHeight; x.drawImage(i, cx - w / 2, by - h, w, h); } };
      var T = function (s, y, f, c) { x.font = f; x.fillStyle = c; x.fillText(s, W / 2, y); }, J = 'px Jua, "Pretendard Variable", sans-serif';
      x.fillStyle = '#FFFBEC'; x.fillRect(0, 0, W, Ht); x.textAlign = 'center';
      x.strokeStyle = '#F7B928'; x.lineWidth = 22; x.strokeRect(36, 36, W - 72, Ht - 72); x.strokeStyle = '#8B5A1E'; x.lineWidth = 3; x.strokeRect(64, 64, W - 128, Ht - 128);
      ['#F0523D', '#F79A1E', '#37A84A', '#2C86E8', '#9257E0'].forEach(function (c, i) { x.strokeStyle = c; x.lineWidth = 13; x.beginPath(); x.arc(W / 2, 410, 305 - i * 13, Math.PI, 0); x.stroke(); });
      put(I[0], W / 2, 335, 130); T('완주 상장', 445, '96' + J, '#4A260A');
      var n = p.name + (p.title ? ' ' + p.title : ''), s = 92; x.font = s + J; while (x.measureText(n).width > 700 && s > 40) { s -= 4; x.font = s + J; } T(n, 605, s + J, '#C2410C');
      x.fillStyle = '#F7B928'; x.fillRect(W / 2 - 230, 632, 460, 6);
      ['위 사람은 성경 놀이터 말씀 게임', '다섯 개를 끝까지 모두 마쳤기에', '이 상장을 주어 칭찬합니다.'].forEach(function (t, i) { T(t, 725 + i * 62, '44' + J, '#4A260A'); });
      T('주의 말씀은 내 발에 등이요 내 길에 빛이니이다', 945, '34' + J, '#2F6B2F'); T('시편 119:105', 992, '28' + J, '#5B7A3A');
      T(+dt[0] + '년 ' + +dt[1] + '월 ' + +dt[2] + '일', 1120, '40' + J, '#4A260A'); T('운평장로교회' + (p.gets ? ' 주일학교' : ''), 1196, '54' + J, '#4A260A');
      put(I[1], 190, 1310, 240); put(I[2], 810, 1310, 225); for (var k = -1; k < 2; k++) put(I[3], W / 2 + k * 74, 1300, 58);
      var u = cv.toDataURL('image/png'), box = d.querySelector('.cv'); box.innerHTML = '<img src="' + u + '" alt="' + esc(p.name) + ' 말씀 게임 완주 상장">'; box.removeAttribute('aria-busy'); d.querySelector('#ceSave').href = u;
    });
    return d;
  }
  function left(p) { var n = 25; IDS.forEach(function (g) { for (var s = 1; s <= 5; s++) if (starOf(p, g, s)) n--; }); return n; }

  function stage(g) {
    var p = me(), f = INFO[g], h = '';
    for (var s = 1; s <= 5; s++) { var open = s === 1 || starOf(p, g, s - 1) > 0; h += '<button type="button" data-s="' + s + '"' + (open ? '' : ' disabled') + '><em>' + (open ? s : '🔒') + '</em><b>' + f.s[s - 1] + '</b>' + stars(starOf(p, g, s)) + '</button>'; }
    sheet('<div class="stage" style="--c:' + f.c + '"><img src="' + img(f.im) + '" alt=""><h2>' + f.t + '</h2><p>' + f.how + '</p><div class="lv">' + h + '</div>' + (p.guest || p.done.indexOf(g) >= 0 ? '' : '<p class="tip">이번 주 미션: 2단계 이상을 별 2개 이상으로 마치' + (p.gets ? '면 ' + gameOf(g).amount + '달란트' : '기') + '</p>') + '</div>').querySelector('.lv').onclick = function (e) { var b = e.target.closest('[data-s]'); if (b) { snd('tap'); close(); play(g, +b.dataset.s); } };
  }

  /* ── 한 판 ── */
  function play(g, s) {
    if (busy) return; busy = true; var p = me(), go = function (id) { busy = false; run(g, s, id); };
    if (p.guest) return go(null);
    rpc('ss_game_start', { p_game: g, p_stage: s, p_member: p.key }).then(go).catch(function (e) { busy = false; if (e.status) toast(e.message); else { toast('인터넷이 끊겨 연습으로 해요'); run(g, s, null); } });
  }
  function run(g, s, id) {
    var f = INFO[g]; scrollTo(0, 0);
    app.innerHTML = '<main class="sg-play g-' + g + '"><header><button type="button" class="sg-back" id="pBack">' + BACK + '</button><div class="t"><b>' + f.t + '</b><small>' + s + '단계 · ' + f.s[s - 1] + '</small></div><div class="hud"><span id="hHeart"></span><span id="hCombo"></span><span id="hInfo"></span></div><div class="pb"><i id="hBar"></i></div></header><div class="board"></div><footer id="pHelp"></footer></main>';
    var $ = function (i) { return document.getElementById(i); }, game, over = false;
    var ctx = {
      el: app.querySelector('.board'), stage: s, snd: snd, toast: toast, dev: DEV,
      hud: function (o) { if (o.hearts != null) $('hHeart').innerHTML = '<span aria-label="남은 기회 ' + o.hearts + '">' + '❤'.repeat(Math.max(0, o.hearts)) + '<s>' + '❤'.repeat(Math.max(0, 3 - o.hearts)) + '</s></span>'; $('hCombo').textContent = o.combo > 1 ? o.combo + '연속!' : ''; if (o.info != null) $('hInfo').textContent = o.info; $('hBar').style.width = Math.max(0, Math.min(1, o.bar || 0)) * 100 + '%'; },
      help: function (l) { $('pHelp').innerHTML = ''; l.forEach(function (x) { var b = document.createElement('button'), n = x.n; b.type = 'button'; b.className = 'sg-btn help'; var t = function () { b.textContent = x.label + ' ' + n; b.disabled = !n; }; t(); b.onclick = function () { if (n && x.fn()) { n--; snd('tap'); t(); } }; $('pHelp').appendChild(b); }); },
      end: function (win, st) { if (over) return; over = true; if (game) game.stop(); result(g, s, id, win, st); }
    };
    inner = function () { over = true; game.stop(); map(); }; $('pBack').onclick = function () { snd('tap'); inner(); };
    game = G.games[g](ctx); playing = game; trail();
  }

  function confetti(d) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; for (var i = 0; i < 36; i++) { var e = document.createElement('i'); e.className = 'cf'; e.style.cssText = 'left:' + Math.random() * 100 + '%;background:' + ['#FFD23F', '#FF7A59', '#4FC3F7', '#7ED957', '#C98BFF'][i % 5] + ';animation-delay:' + Math.random() * .8 + 's;animation-duration:' + (2 + Math.random() * 1.5) + 's'; d.appendChild(e); } }
  function result(g, s, id, win, st) {
    var p = me(), f = INFO[g];
    if (!win) {
      snd('bad'); var d0 = sheet('<div class="res"><img src="' + img('ez') + '" alt=""><h2>아쉬워요, 거의 다 왔어요!</h2><p>다시 하면 꼭 할 수 있어요.</p><button type="button" class="sg-btn big" id="rAgain">다시 하기</button><button type="button" class="sg-btn line" id="rMap">지도로</button></div>', '', true);
      d0.querySelector('#rAgain').onclick = function () { snd('tap'); close(); play(g, s); }; d0.querySelector('#rMap').onclick = function () { snd('tap'); close(); map(); }; return;
    }
    snd('win'); var c = G.shuffle(PEOPLE.filter(function (x) { return p.cards.indexOf(x.id) < 0; }))[0] || G.shuffle(PEOPLE)[0];
    var d = sheet('<div class="res"><h2>' + ['', '잘했어요!', '훌륭해요!', '완벽해요!'][st] + '</h2>' + stars(0, 'huge') + '<div class="quiz"><p class="ql">말씀 문제</p><h3>' + c.q + '</h3>' + G.shuffle(c.a).map(function (a) { return '<button type="button" class="qa">' + a + '</button>'; }).join('') + '</div></div>', '', true);
    confetti(d); [].slice.call(d.querySelectorAll('.huge .sg-star'), 0, st).forEach(function (e, i) { setTimeout(function () { e.classList.add('on'); snd('star', i); }, 350 + i * 380); });
    // 말씀 문제에서 뒤로 가도 받은 별은 저장한다(카드만 없음)
    var asked = false; d._leave = function () { if (!asked) { asked = true; fin(save(g, s, id, st, null), g, s, st); } }; d.querySelector('.quiz').onclick = function (e) {
      var b = e.target.closest('.qa'); if (!b || asked) return; asked = true; var ok = b.textContent === c.a[0], got = ok && p.cards.indexOf(c.id) < 0;
      [].forEach.call(d.querySelectorAll('.qa'), function (x) { x.classList.add(x.textContent === c.a[0] ? 'ok' : 'dim'); }); if (!ok) b.classList.add('no'); snd(ok ? 'good' : 'bad', 3);
      var sv = save(g, s, id, st, got ? c.id : null); setTimeout(function () { if (got) { var k = card(c, true); snd('coin'); k._leave = k.querySelector('#cOk').onclick = function () { snd('tap'); fin(sv, g, s, st); }; } else { toast(ok ? '맞았어요! 이미 가진 카드예요' : '답은 「' + c.a[0] + '」이에요'); setTimeout(function () { fin(sv, g, s, st); }, 900); } }, 1000);
    };
  }
  function keep(p, g, s, st, cd) { p.stars[g] = p.stars[g] || {}; p.stars[g][s] = Math.max(p.stars[g][s] || 0, st); if (cd && p.cards.indexOf(cd) < 0) p.cards.push(cd); }
  function save(g, s, id, st, cd) {
    var p = me();
    if (p.guest || !id) { if (p.guest) { keep(p, g, s, st, cd); try { localStorage.setItem('ssg_local', JSON.stringify({ stars: p.stars, cards: p.cards })); } catch (e) { } } return Promise.resolve({ off: true, guest: p.guest }); }
    var t = function (n) { return rpc('ss_game_finish', { p_play: id, p_stars: st, p_card: cd }).catch(function (e) { if (!e.status && n) return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return t(n - 1); }); throw e; }); };
    return t(2).then(function (r) { keep(p, g, s, st, cd); H.together = (H.together || 0) + st; p.earned = r.earned; if ((r.awarded > 0 || r.why === 'adult') && p.done.indexOf(g) < 0) p.done.push(g); if (r.clear != null) { var n = new Date(Date.now() + 324e5).toISOString().slice(0, 10); p.clear = { at: n, amount: r.clear }; } return r; }, function (e) { return { err: e.message }; });
  }
  /* 어른이 본인 이름으로 한 판을 마치면 「나의 신앙정원」 나무가 자란다(garden_sync 가 셈한다, 하루 두 게임까지). 정원을 아직 안 만든 분에게는 심으러 가는 길만 보인다 */
  function grow(d, r, st) {
    var p = me(), el = d.querySelector('.grow'); if (!el || r.err || r.off || p.guest || !p.self || p.gets) return;
    var C = { p_church: 'woonpyung' }, put = function (im, h) { el.innerHTML = (im ? '<img src="' + im + '" alt="">' : '') + '<div>' + h + '</div>'; el.hidden = false; };
    rpc('garden_state', C).then(function (a) {
      if (!a || !a.ok) return;
      if (!a.garden || !a.garden.chosen_at) { put('', '<b>말씀 게임을 하면 나무도 자라요</b><a href="garden.html">나의 신앙정원에 나무 심기</a>'); return; }
      return rpc('garden_sync', C).then(function (b) {
        var g = b && b.ok && b.state && b.state.garden; if (!g || b.busy) return;
        var xp = (b.new || []).reduce(function (n, x) { return n + (/^word_game/.test(x.kind) ? +x.xp : 0); }, 0), n = Math.max(0, Math.min(5, g.stage | 0)), names = g.stage_names && g.stage_names.ko || [];
        var lo = g.stage_xp[n] || 0, hi = n < 5 ? g.stage_xp[n + 1] : g.done_xp, pc = hi > lo ? Math.max(0, Math.min(100, Math.round((g.plant_xp - lo) / (hi - lo) * 100))) : 100;
        var up = xp && n > (a.garden.stage | 0), nm = esc(g.plant_name || g.species_name && g.species_name.ko || '나의 나무');
        put('images/garden/default/plants/' + encodeURIComponent(g.species) + '-' + n + '.webp', '<b>' + (up ? nm + ': ' + esc(names[n] || '') + ' 단계가 되었어요!' : xp ? nm + ' +' + xp + ' 자랐어요' : st < 2 ? '별 2개 이상이면 나무가 자라요' : '오늘 게임으로 나무가 자랄 만큼 다 자랐어요') + '</b><i class="gbar"><i style="width:' + pc + '%"></i></i><small>' + (n < 5 ? esc(names[n + 1] || '다음') + '까지 ' : '거두기까지 ') + Math.max(0, hi - g.plant_xp) + ' 남았어요</small><a href="garden.html">나의 신앙정원 보기</a>');
      });
    }).catch(function () { });   // 정원이 안 열려도 게임 결과는 그대로
  }
  function fin(sv, g, s, st) {
    sv.then(function (r) {
      if (r.clear != null && !r.seen) {   // 완주! 축하를 먼저 보여 주고 이어서 이번 판 결과로
        r.seen = true; snd('win'); var k = sheet('<div class="res clr"><img src="' + img('crown') + '" alt=""><h2>말씀 게임 완주!</h2><p>다섯 게임을 끝까지 모두 마쳤어요.' + (r.clear > 0 ? '<br>완주 선물로 <b>' + r.clear + '달란트</b>를 받았어요!' : '') + '</p><div class="grow" hidden></div><button type="button" class="sg-btn big" id="clOk">상장 받기</button></div>', '', true);
        confetti(k); grow(k, r, 3); k.querySelector('#clOk').onclick = function () { snd('coin'); map(); scrollTo(0, 0); cert(me()); }; return;
      }
      var give = r.awarded > 0, t = r.err ? '기록을 저장하지 못했어요. ' + esc(r.err) : r.off ? (r.guest ? '그냥 하기는 달란트가 없어요.' : '연습이라 기록이 남지 않았어요.') :
        give ? '이번 주 ' + r.earned + ' / ' + r.week_max + '달란트를 받았어요.' : { mission: '2단계 이상을 별 2개 이상으로 마치면 ' + (me().gets ? '달란트를 받아요.' : '미션 도장을 찍어요.'), done: '이 게임의 이번 주 달란트는 이미 받았어요.', max: '이번 주 달란트를 모두 받았어요!', adult: '이번 주 말씀 미션에 도장을 찍었어요!', closed: '아직 열기 전이라 달란트는 나가지 않았어요.', off: '' }[r.why] || '';
      var d = sheet('<div class="res">' + (give ? '<div class="coin">+' + r.awarded + '<small>달란트</small></div>' : stars(st, 'mid')) + '<h2>' + (give ? '말씀 미션 성공!' : INFO[g].t + ' ' + s + '단계 완료') + '</h2><p>' + t + '</p><div class="grow" hidden></div>' + (s < 5 ? '<button type="button" class="sg-btn big" id="fNext">다음 단계</button>' : '') + '<button type="button" class="sg-btn line" id="fAgain">한 번 더</button><button type="button" class="sg-btn line" id="fMap">지도로</button></div>', '', true);
      grow(d, r, st); if (give) { snd('coin'); confetti(d); }
      var on = function (i, fn) { var b = d.querySelector(i); if (b) b.onclick = function () { snd('tap'); close(); fn(); }; }; on('#fNext', function () { if (r.err) { map(); return; } play(g, s + 1); }); on('#fAgain', function () { play(g, s); }); on('#fMap', function () { map(); scrollTo(0, 0); });
    });
  }
  load();
})();
