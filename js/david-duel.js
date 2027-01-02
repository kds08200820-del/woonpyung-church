/* david-duel.js — 다윗의 돌 던지기 대결: 화면 · 조작 · 무기고 · 혼자 하기 · 둘이 하기.
 * 놀이터의 방으로 들어오면(PlayRoom.arrive) 두 기기가 던지기 목록을 주고받고, 각자 같은 규칙으로 계산한다. */
console.log('[david-duel.js] v20270103dv3');
(function () {
  'use strict';
  var D = window.DUEL, E = window.DuelEngine, A = window.DuelArt, by = E.by, app = document.getElementById('app'), $ = function (i) { return document.getElementById(i); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ── 저장 ── */
  var KEY = 'dv_duel', S = { money: 30, tal: 20, day: '', used: 0, xp: 0, w: { sling1: 0 }, s: { pebble: 0, brook: 0 }, g: {}, use: { w: 'sling1', s: ['pebble', 'brook'] }, clear: 0, win: 0 };
  try { var o = JSON.parse(localStorage.getItem(KEY)); if (o && o.w && o.s && o.use) for (var k in o) S[k] = o[k]; } catch (e) { }
  /* 홈페이지에서는 레벨 · 산 것 · 게임 머니를 서버가 셈한다. 차림(use)만 이 기기에 둔다. 해 보실 판은 모두 이 기기에 */
  var SV = null, MN = '데나리온', uKey = '', num = function (n) { return Number(n || 0).toLocaleString('ko-KR'); };
  function hash(t) { for (var h = 7, i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h.toString(36); }
  function put(v) { ['xp', 'clear', 'win', 'money', 'w', 's', 'g'].forEach(function (k) { S[k] = v[k]; }); }
  function pickPlayer(p) { SV.key = p.key; put(p.save); uKey = 'dv_duel_use_' + hash(p.key); S.use = { w: 'sling1', s: ['pebble', 'brook'] }; try { var u = JSON.parse(localStorage.getItem(uKey)); if (u && Array.isArray(u.s)) { S.use.s = ['pebble'].concat(u.s.filter(function (x, i, a) { return x !== 'pebble' && S.s[x] != null && a.indexOf(x) === i; })).slice(0, 6); if (S.w[u.w] != null) S.use.w = u.w; } } catch (e) { } }
  function save() { if (SV) { try { localStorage.setItem(uKey, JSON.stringify(S.use)); } catch (e) { } return; } try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function level(x) { var l = 1, n = 60; while (x >= n && l < 30) { x -= n; l++; n = 60 + l * 14; } return { l: l, x: x, n: n }; }
  function grant() { if (SV) return []; var l = level(S.xp).l, got = []; D.WEAPONS.forEach(function (w) { if (w.lv <= l && S.w[w.id] == null) { S.w[w.id] = 0; got.push(w.n); } }); D.STONES.forEach(function (s) { if (s.lv <= l && S.s[s.id] == null) { S.s[s.id] = 0; got.push(s.n); if (S.use.s.length < 6) S.use.s.push(s.id); } }); if (got.length) save(); return got; }
  grant();
  function mine(name, im) { return { name: name, im: im || 'david', w: S.use.w, wl: S.w[S.use.w] || 0, st: S.use.s.slice(), sl: pick(S.s, S.use.s), gear: S.g }; }
  function pick(o, ids) { var r = {}; ids.forEach(function (i) { r[i] = o[i] || 0; }); return r; }

  /* ── 소리 ── */
  var AC = null, mute = false; try { mute = localStorage.getItem('ssg_mute') === '1'; } catch (e) { }
  function tone(f, at, len, type, vol, to) { var o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + len + .02); }
  function noise(len, vol, cut) { var n = AC.sampleRate * len | 0, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2); var s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(AC.destination); s.start(); }
  function snd(k, n) {
    if (mute) return; try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      if (k === 'tap') tone(560, 0, .06, 'sine', .07); else if (k === 'throw') tone(260, 0, .25, 'sine', .14, 900); else if (k === 'can') { noise(.5, .6, 420); tone(90, 0, .3, 'sine', .4, 40); }
      else if (k === 'boom') { noise(.25 + n / 200, .2 + n / 260, 300 + n * 5); tone(130, 0, .22, 'sine', .22, 45); } else if (k === 'hurt') tone(220, 0, .2, 'triangle', .16, 120); else if (k === 'break') noise(.3, .4, 1500); else if (k === 'hop') tone(320, 0, .09, 'sine', .12, 520);
      else if (k === 'splash') noise(.5, .25, 900); else if (k === 'good') [0, 4, 7].forEach(function (s, i) { tone(392 * Math.pow(2, s / 12), i * .07, .2, 'triangle', .15); }); else if (k === 'win') [0, 4, 7, 12, 7, 12, 16].forEach(function (s, i) { tone(392 * Math.pow(2, s / 12), i * .11, .3, 'triangle', .16); }); else if (k === 'lose') [0, -3, -7].forEach(function (s, i) { tone(330 * Math.pow(2, s / 12), i * .2, .35, 'triangle', .14); });
    } catch (e) { }
  }

  /* ── 화면 도우미 ── */
  var G = null, room = null, raf = 0;
  function page(html, back) { stop(); app.innerHTML = '<div class="pg"><div class="top">' + (back ? '<button type="button" id="back">뒤로</button>' : '<a href="home.html">홈으로</a>') + '<span>레벨 <b>' + level(S.xp).l + '</b>&ensp;' + esc(MN) + ' <b id="mny">' + num(S.money) + '</b></span></div>' + html + '</div>'; scrollTo(0, 0); if (back) $('back').onclick = function () { snd('tap'); back(); }; app.querySelectorAll('canvas[data-i]').forEach(icon); }
  function icon(cv) { var p = cv.dataset.i.split(':'), w = cv.clientWidth || 64, h = cv.clientHeight || 56, d = Math.min(3, window.devicePixelRatio || 1); cv.width = w * d; cv.height = h * d; var c = cv.getContext('2d'), k = h / 100; c.scale(d, d); if (p[0] === 'w') { var wp = by(D.WEAPONS, p[1]), big = wp.f === 'sling' ? 1.2 : wp.f === 'shot' ? 1.3 : 1; c.translate(w / 2 + (wp.f === 'sling' ? k * 12 : 0), h * .46); A.weapon(c, wp, 35, k * big); } else if (p[0] === 's') { var s = by(D.STONES, p[1]); A.stone(c, s, w / 2, h / 2, h * (.2 + .085 * s.s), 0); } else if (p[0] === 'g') A.gear(c, p[1], w / 2, h / 2, k * 1.1); else if (p[0] === 'm') A.man(c, p[1], w / 2, h * .97, h * .92, 1, +p[2] || 0); }
  function on(sel, f) { app.querySelectorAll(sel).forEach(function (b) { b.addEventListener('click', function () { snd('tap'); f(b); }); }); }

  function home() {
    page('<h1>다윗의 돌 던지기</h1><p class="lead">각도와 힘을 맞춰 번갈아 던져요</p><canvas class="hero" id="hero"></canvas><button class="main" id="solo">혼자 하기</button>' + (SV ? '<button class="main alt" id="net">다른 기기와 겨루기</button>' : '') + '<button class="main alt" id="duo">한 기기로 둘이 하기</button><div class="two"><button class="main alt" id="arm">무기고</button><button class="main alt" id="gm">달란트 마켓</button></div>' + '', null);
    if ($('net')) $('net').onclick = function () { location.href = 'playground.html'; }; hero(); $('solo').onclick = function () { snd('tap'); ladder(); }; $('duo').onclick = function () { snd('tap'); duo(); }; $('arm').onclick = function () { snd('tap'); armory('w'); }; $('gm').onclick = function () { snd('tap'); money(home); }; if (SV) market(); if (SV && SV.players.length > 1) { var wh = document.createElement('p'); wh.className = 'note'; wh.innerHTML = esc(SV.players.filter(function (p) { return p.key === SV.key; })[0].name) + ' <button type="button" id="who">바꾸기</button>'; app.firstChild.appendChild(wh); $('who').onclick = function () { snd('tap'); who(home); }; }
  }
  /* 마켓 화면이 아직 없으면 그리로 가는 단추를 감춘다 */
  var mk = null; function market() { mk = mk || fetch('talent-market.html', { method: 'HEAD' }).then(function (r) { return r.ok; }, function () { return false; }); ['gm', 'more'].forEach(function (i) { var b = $(i); if (!b) return; b.hidden = true; mk.then(function (ok) { b.hidden = !ok; if (i === 'gm' && !ok && b.parentNode) b.parentNode.style.gridTemplateColumns = '1fr'; }); }); }
  function who(next) { page('<h2>누가 할까요</h2><ul class="list">' + SV.players.map(function (p, i) { return '<li><button type="button" class="row" data-n="' + i + '"><canvas data-i="m:david"></canvas><span><b>' + esc(p.name) + '</b><small>레벨 ' + level(p.save.xp).l + '</small></span><em></em></button></li>'; }).join('') + '</ul>', null); on('.row', function (b) { reload().then(function () { pickPlayer(SV.players[+b.dataset.n]); next(); }); }); }
  function reload() { return window.PlayRoom.rpc('duel_home').then(function (h) { SV.players = h.players; }, function () { }); }
  /* 게임 머니는 달란트 마켓에서 산다. 해 보실 판에는 마켓이 없어 그 자리에서 연습으로 산다 */
  function money(back) {
    if (SV || !window.PlayMoney) { location.href = 'talent-market.html'; return; }
    page('<h2>달란트 마켓</h2><p class="lead">연습용 달란트로 데나리온을 사 보는 자리예요.</p><div id="pm"></div>', back); var d = new Date(), day = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); if (S.day !== day) { S.day = day; S.used = 0; }
    PlayMoney.view($('pm'), { load: function () { return Promise.resolve({ open: true, rate: 100, day_max: 10, players: [{ key: 'me', name: '', gets: true, talents: S.tal, today: S.used, money: S.money }] }); }, buy: function () { S.tal--; S.used++; S.money += 100; save(); return Promise.resolve({ money: S.money, talents: S.tal, today: S.used }); }, done: function () { snd('good'); $('mny').textContent = num(S.money); } });
  }
  function hero() { var cv = $('hero'); cv.width = 1200; cv.height = 560; var c = cv.getContext('2d'), M = D.MAPS[2], m = new E.Match({ map: 2, seed: 1, players: [mine('', 'david'), mine('', 'red')] }); c.beginPath(); c.rect(0, 0, 1200, 560); c.clip(); A.sky(c, M, 1200, 560, 300, 3); c.save(); c.scale(.47, .47); c.translate(-20, 120); c.drawImage(A.land(m), 0, 0); m.objs.forEach(function (o) { A.obj(c, o); }); A.man(c, 'david', 200, m.P[0].y, 260, 1, 2); A.man(c, 'goliath', 2380, m.P[1].y, 400, -1, 0); c.setLineDash([2, 26]); c.lineCap = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 11; c.beginPath(); c.moveTo(330, 190); c.quadraticCurveTo(1150, -330, 1960, 0); c.stroke(); c.setLineDash([]); A.stone(c, D.STONES[1], 2010, 36, 24, .3); c.restore(); }

  function ladder() {
    page('<h2>혼자 하기</h2><p class="lead">이기면 다음 상대가 열려요. 마지막은 엘라 골짜기의 골리앗이에요.</p><ul class="list">' + D.FOES.map(function (f, i) { var open = i <= S.clear; return '<li><button type="button" class="row" data-n="' + i + '"' + (open ? '' : ' disabled') + '><canvas data-i="m:' + f.im + '"></canvas><span><b>' + f.n + '</b><small>' + D.MAPS[f.map].n + '</small></span><em>' + (i < S.clear ? '이김' : open ? '<b>도전</b>' : '') + '</em></button></li>'; }).join('') + '</ul>', home);
    on('.row', function (b) { var n = +b.dataset.n, f = D.FOES[n]; loadout('이 차림으로 도전', function () { begin({ map: f.map, seed: Math.random() * 1e9 | 0, first: 0, players: [mine('나'), { name: f.n, im: f.im, w: f.w, wl: 0, st: f.st.concat('pebble').filter(function (x, i, a) { return a.indexOf(x) === i; }), sl: {}, gear: {}, hp: f.hp, mul: f.dmg }] }, { ai: f.err, foe: n }); }, ladder); });
  }
  function duo() { maps(function (mi) { loadout('겨루기 시작', function () { var a = mine('왼쪽'), b = mine('오른쪽', 'red'); begin({ map: mi, seed: Math.random() * 1e9 | 0, first: Math.random() * 2 | 0, players: [a, b] }, { both: 1 }); }, duo, '둘이 같은 차림으로 겨뤄요.'); }, home); }
  function maps(next, back) {
    page('<h2>어디에서 겨룰까요</h2><div class="maps"><button type="button" data-m="-1"><canvas width="420" height="210" id="mix"></canvas><b>아무 데나</b><small>열두 곳 가운데 하나</small></button>' + D.MAPS.map(function (m, i) { return '<button type="button" data-m="' + i + '"><canvas data-t="' + i + '" width="420" height="210"></canvas><b>' + m.n + '</b><small>' + m.d + '</small></button>'; }).join('') + '</div>', back);
    var c = $('mix').getContext('2d'); c.fillStyle = '#f1f2f4'; c.fillRect(0, 0, 420, 210); A.man(c, 'david', 140, 190, 150, 1, 1); A.man(c, 'red', 280, 190, 150, -1, 1);
    var q = [].slice.call(app.querySelectorAll('canvas[data-t]')); (function go() { var v = q.shift(); if (!v || !v.isConnected) return; A.thumb(v, +v.dataset.t); setTimeout(go, 0); })();
    on('.maps button', function (b) { var m = +b.dataset.m; next(m < 0 ? Math.random() * 12 | 0 : m); });
  }
  function loadout(label, go, back, note) {
    function draw() {
      var w = by(D.WEAPONS, S.use.w), st = E.weaponStat(w, S.w[w.id] || 0);
      page('<h2>차림 고르기</h2>' + (note ? '<p class="lead">' + note + '</p>' : '') + '<p class="h3">무기 <span>사거리 ' + st.range + ' · 위력 ' + Math.round(st.dmg * 100) + '%</span></p><div class="pick">' + D.WEAPONS.filter(function (x) { return S.w[x.id] != null; }).map(function (x) { return '<button type="button" data-w="' + x.id + '"' + (x.id === S.use.w ? ' class="on"' : '') + '><canvas data-i="w:' + x.id + '"></canvas>' + x.n + '</button>'; }).join('') + '</div><p class="h3">돌 <span>' + S.use.s.length + ' / 6</span></p><div class="pick">' + D.STONES.filter(function (x) { return S.s[x.id] != null; }).map(function (x) { return '<button type="button" data-s="' + x.id + '"' + (S.use.s.indexOf(x.id) >= 0 ? ' class="on"' : '') + '><canvas data-i="s:' + x.id + '"></canvas>' + x.n + '</button>'; }).join('') + '</div><button class="main" id="go">' + label + '</button>', back);
      on('[data-w]', function (b) { S.use.w = b.dataset.w; save(); keep(draw); }); on('[data-s]', function (b) { var s = b.dataset.s, i = S.use.s.indexOf(s); if (s === 'pebble') return; if (i >= 0) S.use.s.splice(i, 1); else if (S.use.s.length < 6) S.use.s.push(s); save(); keep(draw); }); $('go').onclick = function () { snd('tap'); go(); };
    } draw();
  }
  function keep(f) { var y = scrollY; f(); scrollTo(0, y); }

  /* ── 무기고 ── */
  var pct = function (v) { return Math.round(v * 100) + '%'; }, LISTS = { w: ['무기', 'WEAPONS'], s: ['돌', 'STONES'], g: ['장비', 'GEAR'] };
  function lvOf(t, id) { return S[t][id]; }
  function armory(t) {
    page('<h2>무기고</h2><p class="lead">레벨이 오르면 받고, ' + esc(MN) + '으로 먼저 살 수도 있어요.</p><div class="tabs">' + Object.keys(LISTS).map(function (k) { return '<button type="button" data-t="' + k + '"' + (k === t ? ' class="on"' : '') + '>' + LISTS[k][0] + '</button>'; }).join('') + '</div><ul class="list">' + D[LISTS[t][1]].map(function (x) {
      var l = lvOf(t, x.id), have = t === 'g' || l != null, sub = t === 'w' ? '사거리 ' + E.weaponStat(x, l || 0).range + ' · 위력 ' + pct(E.weaponStat(x, l || 0).dmg) : t === 's' ? (x.sp === 'heal' ? '기운 +' + x.heal : '위력 ' + Math.round(E.stoneStat(x, l || 0).dmg) + ' · 넓이 ' + Math.round(E.stoneStat(x, l || 0).r)) + ' · ' + (x.ammo ? x.ammo + '개' : '끝없이') : x.stat + ' ' + +(x.base + x.per * (l || 0)).toFixed(2) + x.unit;
      return '<li><button type="button" class="row" data-x="' + x.id + '"><canvas data-i="' + t + ':' + x.id + '"></canvas><span><b>' + x.n + '</b><small>' + sub + '</small></span><em>' + (have ? '<b>' + (t === 'g' ? (l || 0) : l + 1) + '단계</b>' : '레벨 ' + x.lv + '<br><b>' + num(x.cost) + '</b>') + '</em></button></li>'; }).join('') + '</ul>', home);
    on('.tabs button', function (b) { armory(b.dataset.t); }); on('.row', function (b) { detail(t, b.dataset.x); });
  }
  function detail(t, id) {
    var x = by(D[LISTS[t][1]], id), l = lvOf(t, id), have = t === 'g' || l != null; if (t === 'g') l = l || 0; var cur = l || 0, max = t === 'g' ? 5 : 4, rows, tab, R = function (a, b, c) { return '<tr><th>' + a + '</th><td>' + b + (c ? '<i>' + c + '</i>' : '') + '</td></tr>'; };
    if (t === 'w') {
      var s = E.weaponStat(x, cur); rows = R('사거리', s.range, '걸음 기준, 45도에서 가장 멀리') + R('위력', pct(s.dmg), '돌의 위력에 곱해요') + R('폭발 넓이', pct(s.area)) + R('각도', s.lo + '~' + s.hi + '도') + R('길잡이', s.aim + '초', '날아갈 길이 미리 보이는 시간') + R('한 번에', '돌 ' + s.n + '개');
      tab = '<tr><th>단계</th><th>사거리</th><th>위력</th><th>' + esc(MN) + '</th></tr>' + [0, 1, 2, 3, 4].map(function (i) { var q = E.weaponStat(x, i); return '<tr' + (have && i === cur ? ' class="now"' : '') + '><td>' + (i + 1) + '</td><td>' + q.range + '</td><td>' + pct(q.dmg) + '</td><td>' + (i ? num(x.up[i - 1]) : x.cost ? num(x.cost) : '처음부터') + '</td></tr>'; }).join('');
    } else if (t === 's') {
      s = E.stoneStat(x, cur); rows = (x.sp === 'heal' ? R('기운', '+' + s.heal) : R('위력', Math.round(s.dmg), '이마에 맞으면 1.5배') + R('폭발 넓이', Math.round(s.r)) + R('장애물에', x.wall ? pct(1.3 * x.wall) : '부수지 않음') + R('무게', x.w > 1.02 ? '가벼움' : x.w > .96 ? '보통' : x.w > .9 ? '무거움' : '아주 무거움', '힘 ' + pct(x.w)) + R('바람', x.wind ? pct(x.wind) : '타지 않음')) + R('한 판에', x.ammo ? x.ammo + '개' : '끝없이', x.ammo ? '4단계부터 하나 더' : '');
      tab = '<tr><th>단계</th>' + (x.sp === 'heal' ? '<th>기운</th>' : '<th>위력</th><th>넓이</th>') + '<th>' + esc(MN) + '</th></tr>' + [0, 1, 2, 3, 4].map(function (i) { var q = E.stoneStat(x, i); return '<tr' + (have && i === cur ? ' class="now"' : '') + '><td>' + (i + 1) + '</td>' + (x.sp === 'heal' ? '<td>+' + q.heal + '</td>' : '<td>' + Math.round(q.dmg) + '</td><td>' + Math.round(q.r) + '</td>') + '<td>' + (i ? num(x.up[i - 1]) : x.cost ? num(x.cost) : '처음부터') + '</td></tr>'; }).join('');
    } else { var f = function (i) { return +(x.base + x.per * i).toFixed(2) + x.unit; }; rows = R(x.stat, f(cur)); tab = '<tr><th>단계</th><th>' + x.stat + '</th><th>' + esc(MN) + '</th></tr>' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<tr' + (i === cur ? ' class="now"' : '') + '><td>' + i + '</td><td>' + f(i) + '</td><td>' + (i ? num(x.up[i - 1]) : '처음부터') + '</td></tr>'; }).join(''); }
    var cost = !have ? x.cost : cur < max ? x.up[cur] : 0;
    page('<div class="det"><canvas data-i="' + t + ':' + id + '"></canvas><div><h2>' + x.n + '</h2><p class="lead" style="margin:0">' + x.d + '</p><table class="spec">' + rows + '</table></div></div><table class="lvls">' + tab + '</table>' + (cost ? '<button class="main" id="buy"' + (S.money < cost ? ' disabled' : '') + '>' + num(cost) + esc(MN) + '으로 ' + (have ? '키우기' : '사기') + '</button>' + (S.money < cost ? '<button class="main alt" id="more">달란트 마켓에서 사기</button>' : '') + '<p class="note" id="bmsg" role="status"></p>' : '<p class="note">끝까지 키웠어요.</p>') + (!have ? '<p class="note">레벨 ' + x.lv + '이 되면 그냥 받아요.</p>' : ''), function () { armory(t); });
    if (SV && $('more')) market(); if ($('more')) $('more').onclick = function () { snd('tap'); money(function () { detail(t, id); }); };
    if (cost) $('buy').onclick = function () {
      if (S.money < cost) return; this.disabled = true; var got = function () { if (!have) { if (t === 's' && S.use.s.length < 6) S.use.s.push(id); if (t === 'w') S.use.w = id; } save(); snd('good'); detail(t, id); };
      if (SV) { PlayRoom.rpc('duel_buy', { p_member: SV.key, p_kind: t, p_item: id, p_to: have ? cur + 1 : 0 }).then(function (v) { put(v); got(); }, function (e) { if ($('bmsg')) { $('bmsg').textContent = e.message || '연결이 잘 되지 않았어요.'; $('buy').disabled = false; } }); return; }
      S.money -= cost; S[t][id] = have ? cur + 1 : 0; got();
    };
  }

  /* ── 겨루기 ── */
  var HAZ = { eagle: '독수리', whirl: '회오리', sheep: '양', lion: '사자', storm: '모래바람', rain: '낙석' };
  function stop() { if (G) { G.dead = true; G = null; } cancelAnimationFrame(raf); document.body.style.overflow = ''; }
  function begin(o, mode) {
    stop(); document.body.style.overflow = 'hidden'; var m = new E.Match(o);
    app.innerHTML = '<div id="game"><div id="view"><canvas id="cv"></canvas><div class="hud"><div class="hp" id="h0"><div><span>' + esc(o.players[0].name) + '</span><span></span></div><i><u></u></i></div><div class="wind" id="wind"></div><div class="hp" id="h1"><div><span>' + esc(o.players[1].name) + '</span><span></span></div><i><u></u></i></div></div><canvas id="mini"></canvas><div id="say" role="status"></div><button type="button" id="quit">나가기</button><div class="hud2"><button type="button" id="sound">' + (mute ? '소리 켜기' : '소리 끄기') + '</button><button type="button" id="wide">전체 보기</button></div></div><div class="ctl off" id="ctl"><div class="stones" id="stones"></div><div class="aim"><span class="lb">각도 <b id="av">45도</b></span><div class="ang"><button type="button" class="sq" id="am" aria-label="각도 내리기">−</button><input type="range" id="ar" aria-label="각도" step="1"><button type="button" class="sq" id="ap" aria-label="각도 올리기">+</button></div><span class="lb">힘 <b id="pv">0</b></span><div class="gauge"><u id="gu"></u><s id="gs"></s></div></div><div class="act"><button type="button" class="sq" id="ml" aria-label="왼쪽으로 걷기">◀</button><button type="button" class="sq" id="mr" aria-label="오른쪽으로 걷기">▶</button><button type="button" id="fire">누르고 있다가 놓기</button></div></div></div>';
    var g = G = { m: m, mode: mode, land: A.land(m), sel: {}, last: [0, 0], parts: [], pops: [], cam: { x: m.P[m.cur].x, y: m.P[m.cur].y - 120, z: 1 }, wide: false, free: 0, pose: [0, 0], poseT: [0, 0], acc: 0, t: 0, prev: 0, wait: .6, pow: 0, press: 0, shake: 0, hist: [], my: mode.ai ? [0] : mode.both ? [0, 1] : mode.net ? (mode.net === 'host' ? [0] : mode.net === 'guest' ? [1] : []) : [] };
    m.ev = []; $('quit').onclick = function () { snd('tap'); if (g.over || !g.sure) { if (g.over) return; g.sure = 1; $('quit').textContent = '정말 나갈까요'; setTimeout(function () { if (G === g && $('quit')) { g.sure = 0; $('quit').textContent = '나가기'; } }, 2500); return; } if (mode.onQuit) mode.onQuit(); else home(); };
    $('sound').onclick = function () { mute = !mute; try { localStorage.setItem('ssg_mute', mute ? '1' : '0'); } catch (e) { } this.textContent = mute ? '소리 켜기' : '소리 끄기'; };
    $('wide').onclick = function () { g.wide = !g.wide; g.free = 0; this.textContent = g.wide ? '가까이 보기' : '전체 보기'; };
    controls(g); size(g); turnUI(g); say(D.MAPS[o.map].n, 1.4); raf = requestAnimationFrame(loop); return g;
  }
  function size(g) { var v = $('view'); if (!v) return; var r = v.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); g.vw = r.width; g.vh = r.height; g.d = d; var c = $('cv'); c.width = r.width * d; c.height = r.height * d; var n = $('mini'), b = n.getBoundingClientRect(); g.mw = n.width = b.width * d; g.mh = n.height = b.height * d; }
  addEventListener('resize', function () { if (G) size(G); });
  function say(t, s) { var e = $('say'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(function () { e.classList.remove('on'); }, (s || 1.2) * 1000); }
  function myTurn(g) { return !g.over && !g.m.busy && g.wait <= 0 && !g.sent && g.my.indexOf(g.m.cur) >= 0; }
  function hold(el, f) { var t = 0, go = function (e) { e.preventDefault(); if (t) return; f(); t = setTimeout(function rep() { f(); t = setTimeout(rep, 45); }, 260); }, end = function () { clearTimeout(t); t = 0; }; el.addEventListener('pointerdown', go); ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { el.addEventListener(n, end); }); el.addEventListener('contextmenu', function (e) { e.preventDefault(); }); }
  function angle(g, v) { var p = g.m.P[g.m.cur]; p.ang = clamp(Math.round(v), p.w.lo, p.w.hi); $('ar').value = p.ang; $('av').textContent = p.ang + '도'; g.guide = null; }
  function step(g, d) { if (!myTurn(g) || g.press) return; if (!g.m.walk(d)) { g.m.P[g.m.cur].dir = d; if (g.m.P[g.m.cur].move < 2 && !g.told) { g.told = 1; say('이번에는 더 걸을 수 없어요'); } } g.guide = null; g.free = 0; }
  function press(g) { if (!myTurn(g) || g.press) return; var id = g.sel[g.m.cur]; if (by(D.STONES, id).sp === 'heal') { shoot(g, 1); return; } g.press = g.t; g.free = 0; }
  function release(g) { if (!g.press) return; var p = power(g); g.press = 0; if (!myTurn(g)) return; if (p < 8) { g.pow = 0; gauge(g); return; } shoot(g, p); }
  function power(g) { return Math.min(100, Math.round((g.t - g.press) / 2.1 * 100)); }
  function gauge(g) { $('gu').style.width = g.pow + '%'; $('pv').textContent = g.pow; }
  function shoot(g, pw) { var m = g.m, p = m.P[m.cur], i = D.STONES.indexOf(by(D.STONES, g.sel[m.cur])), s = [m.turn, p.ang, pw, i, p.x, p.y, p.dir]; if (pw > 1) { g.last[m.cur] = pw; } act(g, s); if (g.mode.onShot) g.mode.onShot(s); }
  function act(g, s) { var m = g.m, p = m.P[m.cur], st = D.STONES[s[3]]; p.ang = s[1]; g.hist.push(s); if (s[2] > 1) { g.pose[m.cur] = 2; g.poseT[m.cur] = .7; } g.free = 0; g.sent = 1; m.fire(s); $('ctl').classList.add('off'); if (s[2] && st) { g.follow = 1; } }
  function controls(g) {
    $('ar').oninput = function () { if (myTurn(g)) angle(g, +this.value); }; hold($('am'), function () { if (myTurn(g)) angle(g, g.m.P[g.m.cur].ang - 1); }); hold($('ap'), function () { if (myTurn(g)) angle(g, g.m.P[g.m.cur].ang + 1); });
    var walk = 0; [['ml', -1], ['mr', 1]].forEach(function (b) { var e = $(b[0]); e.addEventListener('pointerdown', function (ev) { ev.preventDefault(); g.walk = b[1]; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { e.addEventListener(n, function () { g.walk = 0; }); }); e.addEventListener('contextmenu', function (e) { e.preventDefault(); }); });
    var f = $('fire'); f.addEventListener('pointerdown', function (e) { e.preventDefault(); try { f.setPointerCapture(e.pointerId); } catch (x) { } press(g); }); f.addEventListener('pointerup', function () { release(g); }); f.addEventListener('pointercancel', function () { g.press = 0; g.pow = 0; gauge(g); }); f.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    var v = $('cv'), d = null; v.addEventListener('pointerdown', function (e) { d = { x: e.clientX, y: e.clientY, cx: g.cam.x, cy: g.cam.y }; try { v.setPointerCapture(e.pointerId); } catch (x) { } }); v.addEventListener('pointermove', function (e) { if (!d) return; if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6) { g.free = 4; g.cam.x = d.cx - (e.clientX - d.x) / g.cam.z * 1.6; g.cam.y = d.cy - (e.clientY - d.y) / g.cam.z * 1.6; } }); ['pointerup', 'pointercancel'].forEach(function (n) { v.addEventListener(n, function () { d = null; }); });
    $('mini').style.pointerEvents = 'auto'; $('mini').addEventListener('pointerdown', function (e) { var r = this.getBoundingClientRect(); g.cam.x = (e.clientX - r.left) / r.width * E.W; g.free = 4; });
  }
  addEventListener('keydown', function (e) { var g = G; if (!g || g.over || /INPUT/.test(e.target.tagName) && /^Arrow/.test(e.key)) return; if (e.key === 'ArrowLeft') g.walk = -1; else if (e.key === 'ArrowRight') g.walk = 1; else if (e.key === 'ArrowUp') { if (myTurn(g)) angle(g, g.m.P[g.m.cur].ang + 1); } else if (e.key === 'ArrowDown') { if (myTurn(g)) angle(g, g.m.P[g.m.cur].ang - 1); } else if (e.code === 'Space' && !e.repeat && !/BUTTON/.test(e.target.tagName)) press(g); else return; e.preventDefault(); });
  addEventListener('keyup', function (e) { var g = G; if (!g) return; if (/^Arrow(Left|Right)$/.test(e.key)) g.walk = 0; if (e.code === 'Space') release(g); }); addEventListener('blur', function () { if (G) { G.walk = 0; G.press = 0; } });

  function bars(g) { g.m.P.forEach(function (p, i) { var h = $('h' + i); h.querySelectorAll('span')[1].textContent = p.hp; h.querySelector('u').style.width = p.hp / p.max * 100 + '%'; h.classList.toggle('low', p.hp / p.max < .3); h.classList.toggle('cur', i === g.m.cur && !g.over); }); }
  function turnUI(g) {
    var m = g.m, p = m.P[m.cur], me = g.my.indexOf(m.cur) >= 0; g.sent = 0; g.follow = 0; g.pow = 0; g.press = 0; g.told = 0; g.guide = null; g.left = g.mode.net ? 30 : 0; if (!g.sel[m.cur] || p.bag[g.sel[m.cur]] === 0) g.sel[m.cur] = p.order[0]; if (m.turn < 2) p.ang = clamp(50, p.w.lo, p.w.hi);
    bars(g); $('wind').innerHTML = '바람<b>' + (p.blind && me ? '?' : m.wind ? (m.wind < 0 ? '← ' : '') + Math.abs(m.wind) + (m.wind > 0 ? ' →' : '') : '0') + '</b>'; $('ctl').classList.toggle('off', !me);
    if (me) { stonesUI(g); var r = $('ar'); r.min = p.w.lo; r.max = p.w.hi; angle(g, p.ang); gauge(g); var s = $('gs'), l = g.last[m.cur]; s.style.display = l ? 'block' : 'none'; s.style.left = l + '%'; }
    g.wait = m.turn ? .5 : 1.5; g.ai = 0; g.aim = null; if (m.turn) say(me ? (g.mode.both ? p.name + ' 차례' : p.blind ? '모래바람에 앞이 안 보여요' : '내 차례') : p.name + '의 차례', 1);
  }
  function stonesUI(g) { var p = g.m.P[g.m.cur], b = $('stones'); b.innerHTML = p.order.map(function (id) { var s = by(D.STONES, id), n = p.bag[id]; return '<button type="button" data-s="' + id + '"' + (n === 0 ? ' disabled' : '') + (id === g.sel[g.m.cur] ? ' class="on"' : '') + '><canvas data-i="s:' + id + '"></canvas>' + s.n + (n > 0 ? ' ' + n : '') + '</button>'; }).join(''); b.querySelectorAll('canvas').forEach(icon); b.querySelectorAll('button').forEach(function (e) { e.onclick = function () { if (!myTurn(g)) return; snd('tap'); g.sel[g.m.cur] = e.dataset.s; g.guide = null; stonesUI(g); $('fire').textContent = by(D.STONES, e.dataset.s).sp === 'heal' ? '마시기' : '누르고 있다가 놓기'; }; }); $('fire').textContent = by(D.STONES, g.sel[g.m.cur]).sp === 'heal' ? '마시기' : '누르고 있다가 놓기'; }

  function events(g) {
    var m = g.m, l = m.ev; m.ev = []; l.forEach(function (e) {
      var P = m.P[e.p]; if (e.k === 'throw') snd(e.f === 'can' ? 'can' : 'throw'); if (e.k === 'carve') A.carve(g.land, e.x, e.y, e.r); if (e.k === 'mud') A.mud(g.land, e.x, e.y, e.r);
      if (e.k === 'boom') { snd('boom', e.r); g.shake = Math.min(12, e.r / 7); g.cam.hx = e.x; g.cam.hy = e.y; g.cam.ht = 1; var n = Math.min(26, e.r / 3 | 0), fire = e.s.sp === 'fire'; for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, v = 60 + Math.random() * e.r * 4; g.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, t: .5 + Math.random() * .6, r: 2 + Math.random() * 5, c: fire ? (i % 2 ? '#F28C28' : '#FFD15C') : i % 3 ? m.map.soil[i % 2] : e.s.c }); } g.parts.push({ x: e.x, y: e.y, ring: e.r, t: .3, T: .3 }); }
      if (e.k === 'hurt') { snd('hurt'); g.pops.push({ x: P.x, y: P.y - P.h - 12, t: 1.4, s: '-' + e.d }); g.pose[e.p] = P.hp ? 4 : 5; g.poseT[e.p] = P.hp ? .6 : 99; var w = { head: '이마 명중!', hit: '명중!', water: '물에 빠졌어요', fire: '앗, 뜨거워요', lion: '사자가 달려들었어요', sheep: '양은 지켜 줘야 해요', fall: '높은 데서 떨어졌어요' }[e.why]; if (w) say(w, 1.3); bars(g); }
      if (e.k === 'heal') { snd('good'); g.pops.push({ x: P.x, y: P.y - P.h - 12, t: 1.4, s: '+' + e.d, g: 1 }); bars(g); } if (e.k === 'gift') { snd('good'); say(e.g === 'heal' ? '떡과 포도, 기운 +20' : e.g === 'double' ? '다음 돌은 1.5배로 세요' : '돌이 하나씩 더 생겼어요', 1.5); bars(g); }
      if (e.k === 'break') { snd('break'); for (i = 0; i < 14; i++) g.parts.push({ x: e.x + (Math.random() - .5) * e.w, y: e.y + (Math.random() - .5) * e.h, vx: (Math.random() - .5) * 260, vy: -Math.random() * 260, t: 1, r: 4 + Math.random() * 6, c: /stone|tower|gate|pillar|brick/.test(e.t) ? '#A99F8A' : e.t === 'ice' ? '#CDE9F6' : '#9E7040', sq: 1 }); }
      if (e.k === 'hop' || e.k === 'split' || e.k === 'pierce') snd('hop'); if (e.k === 'splash') { snd('splash'); for (i = 0; i < 12; i++) g.parts.push({ x: e.x, y: m.map.water, vx: (Math.random() - .5) * 160, vy: -100 - Math.random() * 200, t: .8, r: 4, c: '#A9DDF2' }); }
      if (e.k === 'eagle') say('독수리에 부딪혔어요'); if (e.k === 'rain') say('위에서 돌이 떨어져요!'); if (e.k === 'lion') say('사자를 쫓아냈어요'); if (e.k === 'dust') say('상대의 눈앞이 뿌예져요'); if (e.k === 'salt') say('상대가 다음에 못 걸어요'); if (e.k === 'out') say('멀리 날아가 버렸어요');
      if (e.k === 'over') finish(g, e.w);
    });
  }
  function finish(g, w, why) {
    if (g.over) return; g.over = true; $('ctl').classList.add('off'); [0, 1].forEach(function (i) { if (w === i) { g.pose[i] = 3; g.poseT[i] = 99; } }); var me = g.my.length === 1 ? g.my[0] : -1, won = w === me; snd(me < 0 || won ? 'win' : 'lose'); if (why) say(why, 2); if (g.mode.onEnd) g.mode.onEnd(w, won);
    var a = level(S.xp).l, p = g.m.P[me], res = null, foe = g.mode.foe, first = won && foe != null && foe >= S.clear;
    if (me >= 0 && SV) { var had = { w: S.w, s: S.s }; res = PlayRoom.rpc('duel_result', { p_member: SV.key, p_foe: foe == null ? null : foe, p_end: w < 0 ? 'draw' : won ? 'win' : 'lose', p_hits: p.hits }).then(function (r) { put(r.save); var got = []; [['w', D.WEAPONS], ['s', D.STONES]].forEach(function (k) { k[1].forEach(function (x) { if (S[k[0]][x.id] != null && had[k[0]][x.id] == null) { got.push(x.n); if (k[0] === 's' && S.use.s.length < 6) S.use.s.push(x.id); } }); }); save(); return { xp: r.xp, money: r.money, got: got }; }, function (e) { return { err: e.message && /[가-힣]/.test(e.message) ? e.message : '연결이 잘 되지 않아 기록을 저장하지 못했어요.' }; }); }
    else if (me >= 0) { var xp = (won ? 50 : 18) + Math.min(p.hits, 12) * 4, mo = !won ? 0 : foe == null ? 0 : first ? (foe === 11 ? 50 : 10) : 2; if (first) S.clear = foe + 1; S.xp += xp; S.money += mo; if (won) S.win++; save(); res = Promise.resolve({ xp: xp, money: mo, got: grant() }); }
    setTimeout(function () {
      if (G !== g) return; var boss = g.mode.foe === 11 && won, d = document.createElement('div'); d.id = 'end'; d.innerHTML = '<div class="pg"><canvas id="ec"></canvas><h2>' + (w < 0 ? '비겼어요' : me < 0 ? esc(g.m.P[w].name) + ' 승리' : won ? (boss ? '골리앗을 이겼어요' : '이겼어요') : '아쉽게 졌어요') + '</h2>' + (boss ? '<p class="lead">너는 칼과 창과 단창으로 내게 나아 오거니와 나는 만군의 여호와의 이름 곧 네가 모욕하는 이스라엘 군대의 하나님의 이름으로 네게 나아가노라<br>사무엘상 17:45</p>' : '') + (me >= 0 ? '<p class="lead" id="gain" role="status">기록하는 중이에요</p>' : '') + '<button class="main" id="again">' + (won && g.mode.foe != null && g.mode.foe < 11 ? '다음 상대' : '한 번 더') + '</button><div class="two"><button class="main alt" id="earm">무기고</button><button class="main alt" id="eout">' + (g.mode.net ? '놀이터로' : '처음으로') + '</button></div></div>'; $('game').appendChild(d);
      if (res) { var ag = $('again'); if (!g.mode.net) ag.disabled = true; res.then(function (q) { if (!$('gain') || G !== g) return; ag.disabled = false; var l = level(S.xp).l; $('gain').innerHTML = q.err ? esc(q.err) : '경험 +' + q.xp + (q.money ? ' · ' + esc(MN) + ' +' + num(q.money) : '') + (l > a ? '<br>레벨 ' + l + '이 되었어요' : '') + (q.got.length ? '<br>새로 받음: ' + q.got.join(', ') : ''); }); }
      var c = $('ec'); c.width = 440; c.height = 400; A.man(c.getContext('2d'), g.m.P[w < 0 || me < 0 ? Math.max(w, 0) : me].im, 220, 390, 360, 1, me >= 0 && !won ? 0 : 3);
      $('again').onclick = function () { snd('tap'); if (g.mode.onAgain) { g.mode.onAgain(this); return; } if (g.mode.foe != null) { ladder(); } else { var o = g.m.o; o.seed = Math.random() * 1e9 | 0; o.first = 1 - o.first; begin(o, g.mode); } }; $('earm').onclick = function () { snd('tap'); if (g.mode.onArm) g.mode.onArm(); else armory('w'); }; $('eout').onclick = function () { snd('tap'); if (g.mode.onQuit) g.mode.onQuit(); else home(); };
      if (g.mode.net) $('earm').hidden = true; if (g.mode.net === 'watch') $('again').hidden = true;
    }, 1900);
  }

  function loop(ts) {
    var g = G; if (!g || g.dead) return; raf = requestAnimationFrame(loop); var dt = Math.min(.05, (ts - (g.prev || ts)) / 1000); g.prev = ts; tick(g, dt); draw(g);
  }
  function tick(g, dt) {
    var m = g.m; g.t += dt; if (g.wait > 0) g.wait -= dt; [0, 1].forEach(function (i) { if (g.poseT[i] > 0) { g.poseT[i] -= dt; if (g.poseT[i] <= 0) g.pose[i] = 0; } });
    if (m.busy) { g.acc += dt; while (g.acc >= E.DT && m.busy) { g.acc -= E.DT; if (m.step()) { events(g); if (m.over) break; if (g.sent) { g.sent = 2; g.rest = .9; } else bars(g); } } events(g); } else if (g.sent === 2 && !g.over) { g.rest -= dt; if (g.rest <= 0) { m.endTurn(); events(g); if (!g.over) turnUI(g); } }
    else if (myTurn(g)) { if (g.walk) { g.stepT = (g.stepT || 0) + dt * 90; while (g.stepT >= 1) { g.stepT--; step(g, g.walk); } events(g); } if (g.press) { g.pow = power(g); gauge(g); } if (g.left) { var b = Math.ceil(g.left); g.left = Math.max(.01, g.left - dt); if (Math.ceil(g.left) !== b && b <= 11) say(String(b - 1), .8); if (g.left <= .02) { g.press = 0; shoot(g, 0); } } }
    else if (!g.over && !m.busy && g.wait <= 0 && !g.sent) { if (g.mode.ai && m.cur === 1) think(g, dt); else if (g.mode.net) { var s = g.mode.next(m.turn, m.cur); if (s) { m.P[m.cur].x = s[4]; m.P[m.cur].y = s[5]; act(g, s); } } }
    if (m.ev.length) events(g); g.parts = g.parts.filter(function (p) { p.t -= dt; if (!p.ring) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; } return p.t > 0; }); g.pops = g.pops.filter(function (p) { p.t -= dt; p.y -= 34 * dt; return p.t > 0; }); if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 26);
    camera(g, dt);
  }
  function think(g, dt) { var m = g.m, p = m.P[1]; g.ai += dt; if (!g.aim) { if (g.ai < .5) return; if (m.turn > 2 && Math.random() < .35) { var d = Math.random() < .5 ? -1 : 1; for (var i = 0; i < 16 && !m.busy; i++) m.walk(d); events(g); if (m.busy) return; } g.aim = m.think(g.mode.ai); g.from = p.ang; g.ai = 0; g.pose[1] = 1; g.poseT[1] = 9; return; } var t = Math.min(1, g.ai / .8); p.ang = Math.round(g.from + (g.aim.ang - g.from) * t); if (g.ai > 1.3) { var a = g.aim; g.aim = null; act(g, [m.turn, a.ang, a.pow, D.STONES.indexOf(by(D.STONES, a.st)), p.x, p.y, p.dir]); } }
  function camera(g, dt) {
    var c = g.cam, m = g.m, base = clamp(g.vh / 660, .5, 1.25), fit = Math.min(g.vw / E.W, g.vh / 900), tx, ty, z = base, q = m.projs[0], p = m.P[m.cur]; if (c.ht > 0) c.ht -= dt; if (g.free > 0) { g.free -= dt; if (!g.wide) { limit(g); return; } }
    if (g.wide) { z = fit; tx = E.W / 2; ty = 640; } else if (q) { tx = q.x + clamp(q.vx * .18, -120, 120); ty = q.y; z = base * .78; } else if (c.ht > 0) { tx = c.hx; ty = c.hy - 40; z = base * .9; } else if (g.over) { p = m.P[Math.max(0, m.winner)]; tx = p.x; ty = p.y - 60; z = base * 1.15; } else { tx = p.x + p.dir * g.vw / base * .2; ty = p.y - 130; }
    var k = 1 - Math.pow(q ? .0008 : .012, dt); c.x += (tx - c.x) * k; c.y += (ty - c.y) * k; c.z += (z - c.z) * (1 - Math.pow(.05, dt)); limit(g);
  }
  function limit(g) { var c = g.cam, w = g.vw / c.z / 2, h = g.vh / c.z / 2; c.x = w * 2 >= E.W ? E.W / 2 : clamp(c.x, w, E.W - w); if (!g.wide) c.y = clamp(c.y, -900, E.H - h); }

  function draw(g) {
    var cv = $('cv'); if (!cv) return; var c = cv.getContext('2d'), m = g.m, M = m.map, k = g.cam, d = g.d, me = myTurn(g); c.setTransform(d, 0, 0, d, 0, 0); A.sky(c, M, g.vw, g.vh, k.x, g.t); var sx = (Math.random() - .5) * g.shake, sy = (Math.random() - .5) * g.shake; c.translate(g.vw / 2 + sx, g.vh / 2 + sy); c.scale(k.z, k.z); c.translate(-k.x, -k.y);
    m.whirls.forEach(function (w) { c.lineCap = 'round'; for (var i = 0; i < 14; i++) { var y = m.ground(w.x) - 10 - i * 56, r = 14 + i * 3.6 + Math.sin(g.t * 5 + i) * 6; c.strokeStyle = 'rgba(255,255,255,' + (.75 - i * .035) + ')'; c.lineWidth = 6; c.beginPath(); c.ellipse(w.x + Math.sin(g.t * 3 + i * .7) * 10, y, r, r * .28, 0, g.t * 7 + i, g.t * 7 + i + 4.4); c.stroke(); } });
    A.back(c, m); c.fillStyle = M.soil[1]; c.fillRect(-200, E.H - 2, E.W + 400, 6000); if (M.water) { c.fillStyle = '#4E9CC4'; c.fillRect(0, M.water + 4, E.W, E.H); } c.drawImage(g.land, 0, 0); if (M.water) { c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 3; c.save(); c.globalCompositeOperation = 'source-over'; c.beginPath(); for (var x = 0; x <= E.W; x += 24) if (!m.solid(x, M.water + 3)) { c.moveTo(x, M.water + Math.sin(x * .03 + g.t * 2) * 2); c.lineTo(x + 15, M.water + Math.sin((x + 15) * .03 + g.t * 2) * 2); } c.stroke(); c.restore(); }
    m.objs.forEach(function (o) { A.obj(c, o); }); m.fires.forEach(function (f) { var gy = m.ground(f.x, Math.max(0, f.y - 60)); for (var i = -2; i < 3; i++) { var h = 22 + 12 * Math.sin(g.t * 9 + i * 2), fx = f.x + i * f.r * .3, fy = m.ground(fx, Math.max(0, gy - 70)) + 3; c.fillStyle = i % 2 ? '#F28C28' : '#E5532D'; c.beginPath(); c.moveTo(fx - 9, fy); c.quadraticCurveTo(fx - 8, fy - h * .5, fx, fy - h); c.quadraticCurveTo(fx + 8, fy - h * .5, fx + 9, fy); c.fill(); } });
    m.beasts.forEach(function (b) { A.man(c, b.t === 'lion' ? 'lion' : 'sheep', b.x, b.y, b.t === 'lion' ? 62 : 44, b.d || 1, 0); });
    if (m.basket) { var bi = A.IM.box; if (bi) c.drawImage(bi.c, m.basket.x - 20, m.basket.y - 44 + Math.sin(g.t * 3) * 2, 40, 45); }
    m.eagles.forEach(function (e, i) { var f = Math.sin(g.t * 6 + i) * 14, x = e.x, y = e.y; c.fillStyle = '#4A3524'; c.beginPath(); c.moveTo(x - 46, y - f); c.quadraticCurveTo(x - 18, y - 16, x, y); c.quadraticCurveTo(x + 18, y - 16, x + 46, y - f); c.quadraticCurveTo(x + 16, y + 3, x, y + 13); c.quadraticCurveTo(x - 16, y + 3, x - 46, y - f); c.fill(); c.fillStyle = '#F3EDE0'; c.beginPath(); c.arc(x + 9, y - 1, 6, 0, 7); c.fill(); c.fillStyle = '#E2A52E'; c.beginPath(); c.moveTo(x + 14, y - 3); c.lineTo(x + 22, y + 1); c.lineTo(x + 14, y + 3); c.fill(); });
    m.P.forEach(function (p, i) {
      var pose = g.pose[i] || (i === m.cur && !g.over && !m.busy && !g.sent ? 1 : 0), f = p.w.f, dv = /^(david|red)$/.test(p.im); if (f === 'cat' || f === 'can') { c.save(); c.translate(p.x + p.dir * (p.hw + 16), p.y - 32); c.scale(p.dir, 1); A.weapon(c, p.w, p.ang, .72); c.restore(); if (pose === 1 || pose === 2) pose = 0; }
      A.man(c, p.im, p.x, p.y, p.h, p.dir, pose); if (f === 'shot' || !dv && f !== 'cat' && f !== 'can') { c.save(); c.translate(p.x + p.dir * (p.hw + 6), p.y - p.h * .5); c.scale(p.dir, 1); A.weapon(c, p.w, p.ang, .5); c.restore(); }
      if (k.z < .55) { c.fillStyle = i ? '#C8372D' : '#2C5F86'; c.beginPath(); var ty = p.y - p.h - 24; c.moveTo(p.x, ty + 14); c.lineTo(p.x - 15, ty - 14); c.lineTo(p.x + 15, ty - 14); c.fill(); }
    });
    if (me) { var p = m.P[m.cur], id = g.sel[m.cur], aim = p.w.aim + E.gear(p, 'eye'), pw = g.press ? power(g) : g.last[m.cur] || 70, gk = [p.x, p.y, p.ang, p.dir, pw, id].join(); if (by(D.STONES, id).sp !== 'heal') { if (!p.blind) { if (g.gk !== gk || !g.guide) { g.gk = gk; g.guide = m.trace(p.ang, pw, id, aim).pts; } g.guide.forEach(function (q, j) { c.globalAlpha = 1 - j / g.guide.length * .75; c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.5; c.beginPath(); c.arc(q[0], q[1], 4.2, 0, 7); c.fill(); c.stroke(); }); c.globalAlpha = 1; } } }
    m.projs.forEach(function (q) { A.stone(c, q.s, q.x, q.y - (q.mode === 'roll' ? 9 : 0), 7 + q.s.s * 3.6, q.a || (q.t + .02) * 9); });
    g.parts.forEach(function (p) { if (p.ring) { var u = 1 - p.t / p.T; c.globalAlpha = 1 - u; c.fillStyle = '#FFF3D0'; c.beginPath(); c.arc(p.x, p.y, p.ring * (.35 + .65 * u), 0, 7); c.fill(); c.globalAlpha = 1; return; } c.globalAlpha = Math.min(1, p.t * 2); c.fillStyle = p.c; if (p.sq) c.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 1.5); else { c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); } }); c.globalAlpha = 1;
    g.pops.forEach(function (p) { c.globalAlpha = Math.min(1, p.t * 2); c.font = '700 ' + 30 / Math.max(.6, k.z) + 'px "Noto Sans KR",sans-serif'; c.textAlign = 'center'; c.lineWidth = 6; c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.strokeText(p.s, p.x, p.y); c.fillStyle = p.g ? '#1E8A4C' : '#D23B2F'; c.fillText(p.s, p.x, p.y); }); c.globalAlpha = 1;
    mini(g);
  }
  function mini(g) { var n = $('mini').getContext('2d'), m = g.m, w = g.mw, h = g.mh, s = w / E.W, t = h / 900, y = function (v) { return (v - 200) * t; }; n.clearRect(0, 0, w, h); n.drawImage(g.land, 0, 200, E.W, 900, 0, 0, w, h); m.objs.forEach(function (o) { n.fillStyle = '#5b5348'; n.fillRect((o.x - o.w / 2) * s, y(o.y - o.h), o.w * s, o.h * t); }); m.P.forEach(function (p, i) { n.fillStyle = i ? '#C8372D' : '#1F5E92'; n.beginPath(); n.arc(p.x * s, y(p.y - 40), 4.5 * g.d, 0, 7); n.fill(); n.strokeStyle = '#fff'; n.lineWidth = 1.5 * g.d; n.stroke(); }); n.fillStyle = '#16181b'; m.projs.forEach(function (q) { n.beginPath(); n.arc(q.x * s, Math.max(3, y(q.y)), 2.5 * g.d, 0, 7); n.fill(); }); var vw = g.vw / g.cam.z; n.strokeStyle = '#16181b'; n.lineWidth = 1.5 * g.d; n.strokeRect(clamp((g.cam.x - vw / 2) * s, 1, w), 1, Math.min(vw * s, w - 2), h - 2); }

  /* ── 놀이터의 방 ── 상태 = { ld 차림, want 할 준비가 된 판, g 지금 판, sh 내가 던진 목록, lost 새로고침으로 진 판, won 상대가 사라져 이긴 판 }
   *  판 번호와 씨앗수는 서버가 정해 세 사람에게 똑같이 보낸다. 맵은 방을 열 때 고른 것(0 = 아무 데나) */
  function clean(l, name, im) { l = l || {}; var w = by(D.WEAPONS, l.w) || D.WEAPONS[0], n = function (v, m) { return clamp(Math.floor(+v) || 0, 0, m); }, st = (Array.isArray(l.st) ? l.st : []).filter(function (s, i, a) { return typeof s === 'string' && by(D.STONES, s) && a.indexOf(s) === i; }).slice(0, 6), sl = {}, gr = {}; if (st.indexOf('pebble') < 0) st = ['pebble'].concat(st.slice(0, 5)); st.forEach(function (s) { sl[s] = n((l.sl || {})[s], 4); }); D.GEAR.forEach(function (x) { gr[x.id] = n((l.gear || {})[x.id], 5); }); return { name: name, im: im, w: w.id, wl: n(l.wl, 4), st: st, sl: sl, gear: gr }; }
  var rnd = 0;
  function netplay(r) {
    room = r; var role = r.role, foe = role === 'host' ? 'guest' : 'host', me = { ld: null, want: 0, g: 0, sh: [] }, now = 0, due = null, asking = false, foeSid = '', log = [], shutWhy = '';
    function out() { if (G) G.dead = true; r.leave().then(go, go); function go() { location.replace('playground.html'); } }
    function st(w) { return w === role ? me : r.last[w]; } function put(p) { for (var k in p) me[k] = p[k]; r.send(me, true); }
    function sid(w) { var x = r.seats.filter(function (q) { return q.role === w; })[0]; return x && x.sid; }
    function wait(t, m) { page('<h2>' + esc(t) + '</h2><p class="lead" role="status">' + esc(m || '') + '</p><canvas class="hero" id="hero"></canvas>' + (role === 'watch' && !shutWhy ? chat() : '') + '<button class="main alt" id="lv">놀이터로</button>', out); hero(); $('lv').onclick = out; if (role === 'watch' && !shutWhy) talk(); }
    function shot(a, n) { if (!Array.isArray(a) || a.length < 7 || a[0] !== n || !a.every(function (v) { return typeof v === 'number' && isFinite(v); })) return null; return [n, clamp(Math.round(a[1]), 0, 90), clamp(Math.round(a[2]), 0, 100), clamp(a[3] | 0, 0, D.STONES.length - 1), clamp(a[4], 24, E.W - 24), clamp(a[5], 0, E.H), a[6] < 0 ? -1 : 1]; }
    function next(n, cur) { var q = st(cur ? 'guest' : 'host'); if (!q || q.g !== now || !Array.isArray(q.sh)) return null; for (var i = 0; i < q.sh.length; i++) if (q.sh[i] && q.sh[i][0] === n) return shot(q.sh[i], n); return null; }
    function start() { if (asking || role !== 'host') return; asking = true; r.start().catch(function (e) { if (!G || G.over) wait('아직 시작하지 못했어요', e && /[가-힣]/.test(e.message || '') ? e.message : '곧 다시 해 볼게요.'); }).then(function () { setTimeout(function () { asking = false; look(); }, 1500); }); }
    /* 두 사람이 다음 판을 하겠다고 하면 연 사람이 시작을 부르고, 번호가 오면 두 사람의 차림이 다 온 뒤에 시작한다 */
    function look() {
      if (shutWhy) return; var f = st(foe), n = r.round + 1;
      if (role === 'host' && me.want === n && f && f.want === n && !r.away(foe) && (!G || G.over)) start();
      if (due) { var h = st('host'), g = st('guest'); if (h && g && h.g === due[0] && g.g === due[0] && h.ld && g.ld) { var d = due; due = null; play(d[0], d[1], h.ld, g.ld); } }
    }
    function play(n, seed, a, b) {
      rnd = now = n; foeSid = sid(foe); gone = 0; var o = r.opt | 0, map = o >= 1 && o <= 12 ? o - 1 : Math.abs(seed | 0) % 12;
      var g = begin({ map: map, seed: seed | 0, first: n % 2, players: [clean(a, r.names.host || '방장', 'david'), clean(b, r.names.guest || '손님', 'red')] }, { net: role, next: next, onShot: function (q) { me.sh.push(q); put(); }, onEnd: function (w, won) { if (role === 'watch') return; var res = w < 0 ? 'draw' : won ? 'win' : 'lose'; setTimeout(function () { r.done(n, res); }, res === 'win' ? 300 : 0); }, onAgain: again, onQuit: out });
      if (role === 'watch') { var c = $('ctl'); c.className = 'ctl talk'; c.innerHTML = chat(); talk(); fast(g); }
    }
    /* 늦게 들어온 구경꾼은 지나간 차례를 바로 따라잡는다 */
    function fast(g) { var m = g.m, set = function () { for (var i = 0; m.busy && i < 6000; i++) m.step(); }, q; if (!next(m.turn + 1, 1 - m.cur)) return; set(); while (!m.over && (q = next(m.turn, m.cur)) && next(m.turn + 1, 1 - m.cur)) { m.P[m.cur].x = q[4]; m.P[m.cur].y = q[5]; m.fire(q); set(); m.endTurn(); set(); } m.ev = m.ev.filter(function (e) { return e.k === 'over'; }); g.land = A.land(m); if (m.ev.length) events(g); if (!g.over) turnUI(g); }
    function again() { if (!sid(foe)) { G && (G.dead = true); ready(); return; } var b = $('again'); if (b) { b.disabled = true; b.textContent = '상대를 기다려요'; } put({ want: r.round + 1 }); look(); }
    function ready() { put({ want: r.round + 1 }); wait(sid(foe) ? '상대를 기다려요' : '방을 열었어요', sid(foe) ? '상대가 준비하면 바로 시작해요.' : '누군가 놀이터에서 참여를 누르고 준비하면 시작해요.'); look(); }
    function left(why) { if (!G || G.over || role === 'watch') return; put({ won: now }); finish(G, role === 'host' ? 0 : 1, why); }
    /* 구경: 글과 빈자리에 앉기 */
    function chat() { return '<div id="log"></div><form id="tk"><input id="msg" maxlength="60" autocomplete="off" placeholder="할 말" aria-label="할 말"><button type="submit">보내기</button></form><p class="note" id="merr" role="status"></p><button type="button" class="main alt" id="sit" hidden>빈자리에 앉기</button>'; }
    function line(m) { var L = $('log'); if (!L) return; var p = document.createElement('p'), b = document.createElement('b'); b.textContent = m.name; p.append(b, ' ' + m.text); L.append(p); L.scrollTop = L.scrollHeight; }
    function talk() { log.forEach(line); $('tk').onsubmit = function (e) { e.preventDefault(); var t = $('msg').value.trim(); if (!t) return; $('msg').value = ''; r.say(t).then(function (bad) { if ($('merr')) $('merr').textContent = bad || ''; if (bad && $('msg') && !$('msg').value) $('msg').value = t; }); }; $('sit').hidden = !!r.names.guest; $('sit').onclick = function () { var b = this; b.disabled = true; r.sit().catch(function (e) { b.disabled = false; $('merr').textContent = e.message; }); }; }
    r.onSay(function (m) { if (role === 'watch') { log = log.concat([m]).slice(-40); line(m); } else if (G && m.sid !== r.sid) say(m.name + ': ' + String(m.text).slice(0, 40), 2.4); });
    r.onRound(function (n, seed) { due = [n, seed]; if (role !== 'watch') put({ g: n, sh: [], want: 0 }); look(); });
    r.onState(function (w, q) { if (role !== 'watch' && w === foe && G && !G.over && q.g === now) { if (q.lost === now) { left('상대가 판을 떠났어요'); return; } if (q.won === now) { finish(G, role === 'host' ? 1 : 0, '자리를 오래 비웠어요'); return; } } look(); });
    r.onSeats(function () { if (role === 'watch') { if ($('sit')) $('sit').hidden = !!r.names.guest; return; } if (G && !G.over && sid(foe) !== foeSid) left('상대가 나갔어요'); else if (me.want && (!G || G.over && !sid(foe))) ready(); });
    r.onClosed(function (w) { shutWhy = w; if (G && !G.over && role !== 'watch') { left('상대가 나갔어요'); } else if (!G || role === 'watch') wait(w, ''); if ($('again')) $('again').hidden = true; });
    var gone = 0; setInterval(function () { look(); if (!G || G.over || role === 'watch' || document.hidden || !r.online()) { gone = 0; return; } if (r.away(foe)) { if (++gone === 3) say('상대의 연결을 기다려요', 3); if (gone > 30) left('상대가 돌아오지 않았어요'); } else gone = 0; }, 1000);
    if (role === 'watch') { wait('구경하러 왔어요', r.names.guest ? '던진 것을 받고 있어요.' : '새 상대를 기다리고 있어요.'); if (r.round && !r.over) due = [r.round, r.seed]; look(); return; }
    /* 겨루다 새로고침하면 던진 목록이 없어지므로 그 판은 진 것으로 한다 */
    if (r.round && !r.over) { put({ g: r.round, lost: r.round }); r.done(r.round, 'lose'); }
    loadout('준비 끝', function () { var m = mine(''); delete m.name; delete m.im; me.ld = m; ready(); }, out, '키운 무기와 돌을 그대로 들고 겨뤄요.');
  }

  function enter() { var go = window.PlayRoom && PlayRoom.arrive ? PlayRoom.arrive('david') : Promise.resolve(null); return go.then(function (r) { if (r) netplay(r); else home(); }); }
  function shut(t, m, room) { app.innerHTML = '<div class="pg"><h2>' + esc(t) + '</h2><p class="lead" role="status">' + esc(m) + '</p><a class="main alt" style="display:grid;place-items:center;text-decoration:none" href="' + (room ? 'playground.html">놀이터로' : 'home.html">홈페이지로') + '</a></div>'; }
  app.innerHTML = ''; A.load().then(function () {
    if (!window.PlayRoom || !PlayRoom.rpc) return enter();
    return PlayRoom.gate().then(function () { return PlayRoom.rpc('duel_home'); }).then(function (h) { var l = h.players; MN = h.money_name || MN; if (!l.length) { shut('정회원만 할 수 있습니다', '교적과 이어진 정회원 계정으로 로그인해 주세요.'); return; } SV = { players: l, key: '' }; var rm = /[?&]room=/.test(location.search) && l.filter(function (p) { return p.key === PlayRoom.me(); })[0]; if (rm) { pickPlayer(rm); return enter(); } if (l.length === 1) { pickPlayer(l[0]); return enter(); } who(enter); });
  }).catch(function (e) { console.warn('[david-duel]', e); shut(e.title || '연결이 잘 되지 않습니다', e.title ? e.message : '잠시 뒤에 다시 열어 주세요.', e.room); });
  window.__duel = { get g() { return G; }, S: S, round: function () { return rnd; }, shoot: function (p) { shoot(G, p); }, tick: function (s) { for (var i = 0; G && i < s * 30; i++) tick(G, 1 / 30); if (G) draw(G); } };
})();
