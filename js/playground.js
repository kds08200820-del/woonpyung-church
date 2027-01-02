/* playground.js — 놀이터: 누가 할지 · 열린 방 · 방 열기 · 순위 (2027-01-02 담임목사 지시)
 * 방 안의 일은 게임 화면과 js/play-room.js 가 맡는다. 콘솔: [playground.js] v20270103pg2 */
console.log('[playground.js] v20270103pg2');
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); }, rpc = PlayRoom.rpc, H = null, busy = false, rankOf = new URLSearchParams(location.search).get('game'), drawn = '';
  function el(t, x, c) { var e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; }
  function msg(t, err) { $('msg').textContent = t || ''; $('msg').className = err ? 'err' : ''; $('msg').hidden = !t; }
  function btn(t, f, c) { var b = el('button', t, c); b.type = 'button'; b.onclick = f; return b; }
  function seg(box, list, on, f) { box.replaceChildren(); box.hidden = list.length < 2; list.forEach(function (x) { var b = btn(x[1], function () { f(x[0]); }); b.setAttribute('aria-pressed', x[0] === on); box.append(b); }); }
  function game(id) { return H.games.filter(function (g) { return g.id === id; })[0]; }
  function opts(g) { return g.info.opts || ['방 열기']; }

  function who() { seg($('who'), H.players.map(function (p) { return [p.key, p.name]; }), PlayRoom.me(), function (k) { PlayRoom.me(k); who(); }); money(); }
  // 데나리온(게임 머니) 잔액: 서버에 지갑(play_shop_home)이 없으면 자리를 숨긴다
  var purse = null;
  function money() {
    var p = purse && (purse.players || []).filter(function (x) { return x.key === PlayRoom.me(); })[0], ok = !!(purse && purse.open && p); if (!p || !p.gets) ok = false; $('purse').hidden = !ok; if (!ok) return;   // 어른은 내지 않으므로 보이지 않는다
    $('have').textContent = Number(p.money || 0).toLocaleString('ko-KR') + purse.money_name; $('fee').textContent = '겨루기 한 판에 ' + purse.entry_fee + purse.money_name + ', 구경과 혼자 하기는 무료';
  }
  function shop() { return rpc('play_shop_home').then(function (x) { purse = x; money(); }).catch(function () { }); }
  function poor() { var p = purse && purse.open && purse.players.filter(function (x) { return x.key === PlayRoom.me(); })[0]; return !!(p && p.gets && p.money < purse.entry_fee); }
  // 참가비가 모자라면 방에 들이지 않고 갈 길을 보인다(마지막 판단은 서버 play_round)
  function fee(g, f) {
    return (poor() ? shop() : Promise.resolve()).then(function () {
      if (!poor()) return f(); busy = false; lack(g);
    });
  }
  function lack(g) {
    msg(purse.money_name + '이 모자랍니다. ', true); var a = el('a', '달란트 마켓'), b = el('a', '혼자 하기'); a.href = 'talent-market.html'; b.href = g ? g.info.page : ''; $('msg').append(a); if (g) $('msg').append(b); scrollTo(0, 0);
  }
  // 한 번 누르면 끝날 때까지 다시 눌리지 않는다
  function act(p) { if (busy) return; busy = true; msg(''); p().catch(function (e) { busy = false; msg(e.message, true); scrollTo(0, 0); load(); }); }
  function open(g, i) { act(function () { return fee(g, function () { return rpc('play_open', { p_game: g.id, p_opt: i, p_member: PlayRoom.me() }).then(function (code) { PlayRoom.go(g, code); }); }); }); }
  function enter(r, want) { act(function () { var f = function () { return rpc('play_enter', { p_code: r.code, p_member: PlayRoom.me(), p_want: want }).then(function () { PlayRoom.go(game(r.game), r.code); }); }; return want === 'guest' ? fee(game(r.game), f) : f(); }); }
  function rooms() {
    var sig = JSON.stringify(H.rooms); if (sig === drawn) return; drawn = sig;   // 그대로면 다시 그리지 않는다(누르는 중에 단추가 바뀌지 않게)
    var d = $('rooms'), list = H.rooms.filter(function (r) { return game(r.game); }); d.replaceChildren(); $('none').hidden = !!list.length;
    list.forEach(function (r) {
      var g = game(r.game), li = el('li'), t = el('div'), o = (g.info.opts || [])[r.opt];
      t.append(el('b', g.title), el('small', (o ? o + ', ' : '') + (r.guest ? r.host + ' 대 ' + r.guest : r.host + '님이 기다립니다') + (r.watch ? ', 구경 ' + r.watch + '명' : ''))); li.append(t);
      if (!r.guest) li.append(btn('참여', function () { enter(r, 'guest'); }, 'main')); li.append(btn('구경', function () { enter(r, 'watch'); })); d.append(li);
    });
  }
  function games() {
    var d = $('games'); d.replaceChildren();
    H.games.forEach(function (g) {
      var li = el('li'), t = el('div'), s = el('span'); if (g.info.img) { var i = new Image(); i.src = g.info.img; i.alt = ''; li.append(i); }
      t.append(el('b', g.title)); if (opts(g).length > 3) {   // 고를 것이 많으면 목록에서
        var c = el('select'); c.setAttribute('aria-label', g.title + ' 고르기'); opts(g).forEach(function (o, n) { var x = el('option', o); x.value = n; c.append(x); }); s.append(c, btn('방 열기', function () { open(g, +c.value); }));
      } else opts(g).forEach(function (o, n) { s.append(btn(o, function () { open(g, n); })); }); li.append(t, s); d.append(li);
    });
  }
  function ranks() {
    if (!game(rankOf)) rankOf = H.games[0] && H.games[0].id; if (!rankOf) { $('rank').hidden = true; return; }
    seg($('rkgame'), H.games.map(function (g) { return [g.id, g.title]; }), rankOf, function (k) { rankOf = k; ranks(); });
    var g = game(rankOf), T = g.info.titles || [], id = rankOf;
    rpc('play_ranks', { p_game: id }).then(function (r) {
      if (id !== rankOf) return; var d = $('ranks'); d.replaceChildren();
      r.top.forEach(function (p) { var li = el('li'), t = el('div'), n = T.filter(function (x) { return p.wins >= x[0]; }).pop(); t.append(el('b', p.name, p.me ? 'me' : '')); if (n) t.append(el('small', n[1])); li.append(el('i', p.rank), t, el('u', p.wins + '승')); d.append(li); });
      $('rknote').textContent = r.top.length ? '같은 상대에게 이긴 것은 하루 세 번까지 셉니다.' : '아직 겨룬 기록이 없습니다.';
      if (location.hash === '#rank') { $('rank').scrollIntoView(); history.replaceState(null, '', location.pathname + location.search); }
    }).catch(function () { $('rknote').textContent = '순위를 불러오지 못했습니다.'; });
  }
  function load() { return rpc('play_home').then(function (h) { var first = !H; H = h; if (first) { games(); ranks(); } rooms(); }); }
  function begin() {
    PlayRoom.gate().then(PlayRoom.quit).then(load).then(function () {
      if (!H.players.length) return msg('교적과 이어진 정회원 계정으로 들어오시면 함께 할 수 있습니다.');
      if (!H.players.some(function (p) { return p.key === PlayRoom.me(); })) PlayRoom.me(H.players[0].key);
      who(); msg(''); $('all').hidden = false; shop().then(function () { if (location.hash === '#short') { history.replaceState(null, '', location.pathname); if (poor()) lack(); } });
      setInterval(function () { if (!document.hidden && !busy) load().then(function () { if ($('msg').textContent === LOST) msg(''); }, function () { msg(LOST, true); }); }, 4000);
    }).catch(function (e) { msg(e.title ? e.title + '. ' + e.message : e.message, true); });
  }
  var LOST = '연결이 잘 되지 않습니다';
  addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });   // 게임에서 뒤로 돌아오면 새로 읽고 자리를 비운다
  if (document.prerendering) document.addEventListener('prerenderingchange', begin, { once: true }); else begin();
})();
