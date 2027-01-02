/* talent-market.js — 주일학교 달란트 마켓 (2027-01-03 담임목사 지시)
 *  · 학생 본인이나 부모가 달란트로 상품과 게임 머니를 산다. 산 것은 부장에게 간다(홈 첫 화면 「새 신청」 숫자와 이 화면의 상품 관리)
 *  · 부장 · 서기 · 관리자: 상품 관리(#manage) — 산 것 전해 주기, 갖고 싶은 것, 상품 넣기(링크나 사진)
 *  · 서버: supabase/20270103_0200_ss_market.sql, 게임 머니는 play_shop_home · play_shop_buy(20270103_0100_play_wallet.sql). 없으면 게임 머니 줄만 숨는다
 */
console.log('[talent-market.js] v20270103tm1');
(function () {
  'use strict';
  var root = document.getElementById('tm'); if (!root) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var num = function (n) { return (Number(n) || 0).toLocaleString('ko-KR'); };
  var day = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; };
  var H = null, M = null, G = null, who = null, find = '', dlg = null;
  try { who = sessionStorage.getItem('tm_who'); } catch (e) { }

  /* ── 로그인 · 서버 ── (js/ss-game.js 와 같은 방식) */
  var SB = String(window.SUPABASE_URL || '').replace(/\/$/, ''), AK = window.SUPABASE_ANON_KEY || '';
  var KEY = ''; try { KEY = 'sb-' + new URL(SB).hostname.split('.')[0] + '-auth-token'; } catch (e) { }
  function sess() { try { var s = JSON.parse(localStorage.getItem(KEY)); s = s && s.currentSession || s; return s && s.access_token ? s : null; } catch (e) { return null; } }
  var refreshing = null;
  function refresh() {
    if (refreshing) return refreshing;
    var st = null, cur; try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) { } cur = st && (st.currentSession || st);
    if (!cur || !cur.refresh_token) return Promise.reject(Object.assign(new Error('login'), { status: 401 }));
    refreshing = fetch(SB + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: AK, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: cur.refresh_token }) })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.access_token) throw Object.assign(new Error('login'), { status: 401 });
        cur.access_token = d.access_token; cur.refresh_token = d.refresh_token || cur.refresh_token; if (d.expires_at) cur.expires_at = d.expires_at; if (d.user) cur.user = d.user;
        localStorage.setItem(KEY, JSON.stringify(st));
      });
    refreshing.then(function () { refreshing = null; }, function () { refreshing = null; }); return refreshing;
  }
  function rpc(name, args, again) {
    var s = sess(); if (!s) return Promise.reject(Object.assign(new Error('login'), { status: 401 }));
    return fetch(SB + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: AK, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) }).then(function (r) {
      if (r.status === 401 && !again) return refresh().then(function () { return rpc(name, args, true); });
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
        if (!r.ok) throw Object.assign(new Error(j && j.message || '연결이 잘 되지 않습니다.'), { status: r.status, code: j && j.code }); return j;
      });
    }, function () { throw new Error('연결이 잘 되지 않습니다. 인터넷을 확인해 주세요.'); });
  }

  /* ── 공통 조각 ── */
  function pic(src, name) {
    return src ? '<span class="tm-pic"><img src="' + esc(src) + '" alt="" loading="lazy"></span>' : '<span class="tm-pic no">' + esc(name) + '</span>';
  }
  function open(html, ready) {
    shut(); dlg = document.createElement('dialog'); dlg.className = 'tm-dlg'; dlg.innerHTML = html; document.body.appendChild(dlg);
    var d = dlg; d.addEventListener('close', function () { d.remove(); if (dlg === d) dlg = null; });
    d.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) d.close(); });
    d.showModal(); if (ready) ready(d); return d;
  }
  function shut() { if (dlg) dlg.close(); }
  // 누르는 동안 막고, 안 되면 까닭을 그 자리에 적는다
  function run(btn, job) {
    var d = btn.closest('dialog'), er = d && d.querySelector('.err'); if (er) er.textContent = '';
    btn.disabled = true;
    return job().then(function (v) { btn.disabled = false; return v; }, function (e) {
      btn.disabled = false; var m = e.status === 401 ? '로그인이 풀렸습니다. 다시 로그인해 주세요.' : e.message;
      if (er) er.textContent = m; else open('<p class="first">' + esc(m) + '</p><div class="go"><button type="button" class="tm-btn" data-close>닫기</button></div>');
      throw e;
    });
  }
  var quiet = function () { };
  function uuid() { return crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (c) { return (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16); }); }
  function me() { var p = H.players; return p.filter(function (x) { return x.key === who; })[0] || p[0] || null; }
  function purse(k) { return G && G.open ? (G.players || []).filter(function (x) { return x.key === k; })[0] : null; }
  function moneyName() { return G && G.money_name || '데나리온'; }

  /* ── 사는 화면 ── */
  var ST = { new: '부장 선생님께 전했습니다', ready: '준비했습니다. 주일에 받으세요', done: '받았습니다', cancelled: '취소했습니다' };
  function tile(p) {
    var out = p.stock === 0;
    return '<li><button type="button" data-p="' + p.id + '"' + (out ? ' class="off"' : '') + '>' + pic(p.image, p.name) + '<span class="n">' + esc(p.name) + '</span><span class="p">' + num(p.price) + '달란트</span>' +
      (out ? '<span class="s">다 팔렸습니다</span>' : p.stock != null && p.stock <= 3 ? '<span class="s">' + p.stock + '개 남았습니다</span>' : '') + '</button></li>';
  }
  function gridHTML() {
    var q = find.trim().toLowerCase(), ps = H.products.filter(function (p) { return !q || (p.name + ' ' + p.note).toLowerCase().indexOf(q) >= 0; });
    return ps.length ? '<ul class="tm-grid">' + ps.map(tile).join('') + '</ul>' : '<p class="tm-empty">' + (q ? '찾는 상품이 없습니다.' : '아직 올라온 상품이 없습니다.') + '</p>';
  }
  function shop() {
    var m = me(), g = m && purse(m.key);
    root.innerHTML = '<div class="tm-head"><h1>달란트 마켓</h1>' + (H.manager ? '<button type="button" data-go="manage">상품 관리</button>' : '') + '</div>' +
      (H.players.length > 1 ? '<div class="tm-who">' + H.players.map(function (p) { return '<button type="button" data-who="' + esc(p.key) + '" aria-pressed="' + (p === m) + '">' + esc(p.name) + '</button>'; }).join('') + '</div>' : '') +
      (m ? '<p class="tm-left"><b>' + num(m.talents) + '</b>달란트' + (H.players.length > 1 ? '' : ' · ' + esc(m.name)) + '</p>' : '<p class="tm-note">주일학교 학생과 부모님이 살 수 있습니다.</p>') +
      (g ? '<div class="tm-money"><div><b>' + esc(moneyName()) + '</b><span>1달란트에 ' + num(G.rate) + ' · 지금 ' + num(g.money) + ' 있습니다</span></div><button type="button" class="tm-btn line" data-money>사기</button></div>' : '') +
      (H.products.length > 8 ? '<input class="tm-find" type="search" placeholder="상품 찾기" aria-label="상품 찾기" value="' + esc(find) + '">' : '') +
      '<div id="tmGrid">' + gridHTML() + '</div>' +
      (m ? '<div class="tm-bar"><h2>갖고 싶은 것</h2><button type="button" class="tm-btn line" data-wish>적기</button></div>' +
        (m.wishes.length ? '<ul class="tm-list">' + m.wishes.map(function (w) {
          return '<li><div class="t"><b>' + esc(w.title) + '</b><span class="tm-dim">' + (w.status === 'added' ? '마켓에 올라왔습니다' : w.status === 'closed' ? '선생님이 보셨습니다' : '부장 선생님께 전했습니다') + '</span></div>' +
            (w.status === 'open' ? '<div class="tm-acts"><button type="button" data-drop="' + w.id + '">빼기</button></div>' : '') + '</li>';
        }).join('') + '</ul>' : '<p class="tm-empty">마켓에 없는 것을 적으면 부장 선생님이 봅니다.</p>') +
        (m.orders.length ? '<h2>산 것</h2><ul class="tm-list">' + m.orders.map(function (o) {
          return '<li>' + pic(o.image, '') + '<div class="t"><b>' + esc(o.name) + '</b><span class="tm-dim">' + day(o.at) + ' · ' + num(o.price) + '달란트 · ' + ST[o.status] + '</span></div>' +
            (o.status === 'new' ? '<div class="tm-acts"><button type="button" data-cancel="' + o.id + '">취소</button></div>' : '') + '</li>';
        }).join('') + '</ul>' : '') : '');
    var f = root.querySelector('.tm-find'); if (f) f.oninput = function () { find = f.value; document.getElementById('tmGrid').innerHTML = gridHTML(); };
  }
  function product(p) {
    var m = me(), lack = m && m.talents < p.price, tk = uuid();
    open(pic(p.image, p.name) + '<h3>' + esc(p.name) + '</h3><div class="p">' + num(p.price) + '달란트</div>' + (p.note ? '<p>' + esc(p.note) + '</p>' : '') +
      (p.link ? '<p><a href="' + esc(p.link) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">상품 자세히 보기</a></p>' : '') +
      (m && !lack && p.stock !== 0 ? '<p>' + esc(m.name) + '의 달란트로 삽니다. 사고 나면 ' + num(m.talents - p.price) + '달란트가 남습니다.</p>' : '') +
      '<p class="err" role="alert">' + (lack && p.stock !== 0 ? num(p.price - m.talents) + '달란트가 모자랍니다.' : '') + '</p>' +
      '<div class="go"><button type="button" class="tm-btn line" data-close>닫기</button>' + (m ? '<button type="button" class="tm-btn" id="tmBuy"' + (lack || p.stock === 0 ? ' disabled' : '') + '>' + (p.stock === 0 ? '다 팔렸습니다' : '사기') + '</button>' : '') + '</div>', function (d) {
        var b = d.querySelector('#tmBuy'); if (!b) return;
        b.onclick = function () {
          run(b, function () { return rpc('ss_market_buy', { p_member: m.key, p_product: p.id, p_price: p.price, p_token: tk }); }).then(function () {
            load(); open('<h3 class="f">' + esc(p.name) + '</h3><p>샀습니다. 부장 선생님이 준비해서 전해 드립니다.</p><div class="go"><button type="button" class="tm-btn" data-close>확인</button></div>');
          }).catch(quiet);
        };
      });
  }
  function money() {
    var m = me(), g = purse(m.key); if (!g) return;
    var stop = g.today >= G.day_max ? '오늘은 ' + G.day_max + '달란트를 모두 썼습니다. 내일 다시 살 수 있습니다.' : m.talents < 1 ? '달란트가 모자랍니다.' : '';
    open('<h3 class="f">' + esc(moneyName()) + ' ' + num(G.rate) + '</h3><div class="p">1달란트</div><p>성경 놀이터에서 씁니다. 지금 ' + num(g.money) + ' 있습니다.\n하루에 ' + G.day_max + '달란트까지 살 수 있고 오늘 ' + num(g.today) + '달란트를 썼습니다. 산 것은 달란트로 되돌릴 수 없습니다.</p>' + (moneyName() === '데나리온' ? '<p>예수님 때에 1데나리온은 일꾼의 하루 품삯이었습니다. 마태복음 20장 2절에 나옵니다.</p>' : '') +
      '<p class="err" role="alert">' + stop + '</p><div class="go"><button type="button" class="tm-btn line" data-close>닫기</button><button type="button" class="tm-btn" id="tmBuy"' + (stop ? ' disabled' : '') + '>1달란트로 사기</button></div>', function (d) {
        var b = d.querySelector('#tmBuy');
        b.onclick = function () { run(b, function () { return rpc('play_shop_buy', { p_member: m.key }); }).then(function () { return load(); }).then(function () { if (d.open) money(); }).catch(quiet); };
      });
  }
  // 쇼핑 앱의 「공유」 글을 붙여도 링크만 골라내고, 이름이 비었으면 나머지 글로 채운다
  function splitLink(link, name) {
    link.addEventListener('change', function () {
      var t = link.value.trim(), m = t.match(/https?:\/\/[^\s]+/i); if (!m) return;
      var rest = t.replace(m[0], ' ').replace(/^\s*(\[[^\]]*\]|쿠팡을 추천합니다!?)/, '').replace(/\s+/g, ' ').trim();
      link.value = m[0]; if (rest && !name.value.trim()) name.value = rest.slice(0, 80);
    });
  }
  function wish() {
    var m = me();
    open('<h3 class="f">갖고 싶은 것 적기</h3><label>이름<input id="wT" maxlength="80"></label><label>상품 링크(없어도 됩니다)<input id="wL" inputmode="url"></label><label>하고 싶은 말(없어도 됩니다)<input id="wN" maxlength="300"></label>' +
      '<p class="err" role="alert"></p><div class="go"><button type="button" class="tm-btn line" data-close>닫기</button><button type="button" class="tm-btn" id="wS">적기</button></div>', function (d) {
        var q = function (s) { return d.querySelector(s); }; splitLink(q('#wL'), q('#wT'));
        q('#wS').onclick = function () { run(this, function () { return rpc('ss_market_wish', { p_member: m.key, p_title: q('#wT').value, p_link: q('#wL').value, p_note: q('#wN').value }); }).then(function () { shut(); load(); }).catch(quiet); };
      });
  }

  /* ── 부장 화면 ── */
  function link(u, t) { return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + t + '</a>' : ''; }
  function manage() {
    var todo = M.orders.filter(function (o) { return o.status === 'new' || o.status === 'ready'; }), old = M.orders.filter(function (o) { return o.status === 'done' || o.status === 'cancelled'; });
    var ws = M.wishes.filter(function (w) { return w.status === 'open'; }), wo = M.wishes.filter(function (w) { return w.status !== 'open'; });
    function ord(o) {
      var live = o.status === 'new' || o.status === 'ready';
      return '<li class="m">' + pic(o.image, '') + '<div class="t"><b>' + esc(o.child) + ' · ' + esc(o.name) + '</b><span class="tm-dim">' + day(o.at) + ' · ' + num(o.price) + '달란트' + (o.status === 'ready' ? ' · 준비함' : o.status === 'done' ? ' · 전해 줌' : o.status === 'cancelled' ? ' · 취소함' : '') + (o.link ? ' · ' + link(o.link, '상품 보기') : '') + '</span></div>' +
        (live ? '<div class="tm-acts">' + (o.status === 'new' ? '<button type="button" class="on" data-set="ready" data-o="' + o.id + '">준비했어요</button>' : '') + '<button type="button"' + (o.status === 'ready' ? ' class="on"' : '') + ' data-set="done" data-o="' + o.id + '">전해 줬어요</button><button type="button" data-set="cancelled" data-o="' + o.id + '">취소</button></div>' : '') + '</li>';
    }
    function wsh(w) {
      return '<li class="m np"><div class="t"><b>' + esc(w.child) + ' · ' + esc(w.title) + '</b><span class="tm-dim">' + day(w.at) + (w.status === 'added' ? ' · 상품으로 올림' : w.status === 'closed' ? ' · 확인함' : '') + (w.note ? ' · ' + esc(w.note) : '') + (w.link ? ' · ' + link(w.link, '상품 보기') : '') + '</span></div>' +
        (w.status !== 'added' ? '<div class="tm-acts"><button type="button"' + (w.status === 'open' ? ' class="on"' : '') + ' data-add="' + w.id + '">상품으로 올리기</button>' + (w.status === 'open' ? '<button type="button" data-seen="' + w.id + '">확인</button>' : '') + '</div>' : '') + '</li>';
    }
    var more = function (rows, f) { return rows.length ? '<details><summary class="tm-more" style="cursor:pointer;padding-top:14px">지난 것 ' + rows.length + '건</summary><ul class="tm-list">' + rows.map(f).join('') + '</ul></details>' : ''; };
    root.innerHTML = '<div class="tm-head"><h1>상품 관리</h1><button type="button" data-go="">마켓 보기</button></div>' +
      '<h2>아이들이 산 것</h2>' + (todo.length ? '<ul class="tm-list">' + todo.map(ord).join('') + '</ul>' : '<p class="tm-empty">전해 줄 것이 없습니다.</p>') + more(old, ord) +
      '<h2>아이들이 갖고 싶은 것</h2>' + (ws.length ? '<ul class="tm-list">' + ws.map(wsh).join('') + '</ul>' : '<p class="tm-empty">새로 적은 것이 없습니다.</p>') + more(wo, wsh) +
      '<div class="tm-bar"><h2>상품</h2><button type="button" class="tm-btn" data-new>상품 넣기</button></div>' +
      (M.products.length ? '<ul class="tm-list">' + M.products.map(function (p) {
        return '<li>' + pic(p.image, '') + '<div class="t"><b>' + esc(p.name) + '</b><span class="tm-dim">' + num(p.price) + '달란트' + (p.stock != null ? ' · ' + p.stock + '개 남음' : '') + (p.sold ? ' · ' + p.sold + '개 팔림' : '') + (p.on_sale ? '' : ' · 감춤') + '</span></div><div class="tm-acts"><button type="button" data-edit="' + p.id + '">고치기</button></div></li>';
      }).join('') + '</ul>' : '<p class="tm-empty">상품 링크를 붙이거나 사진을 올려 첫 상품을 넣어 주세요.</p>');
  }
  function edit(p, w) {
    var img = p && p.image || '', v = p || { name: w ? w.title : '', link: w ? w.link : '', price: '', note: '', stock: null, on_sale: true };
    open('<h3 class="f">' + (p ? '상품 고치기' : '상품 넣기') + '</h3><label>상품 링크<input id="eL" inputmode="url" placeholder="쇼핑몰 주소를 붙여 넣으세요" value="' + esc(v.link) + '"></label>' +
      '<div class="ph"><span id="eP"></span><label><span class="tm-btn line" id="ePt">사진 고르기</span><input type="file" id="eF" accept="image/*"></label></div>' +
      '<label>이름<input id="eN" maxlength="80" value="' + esc(v.name) + '"></label><div class="two"><label>값(달란트)<input id="eA" inputmode="numeric" value="' + esc(v.price) + '"></label><label>수량(비워 두면 제한 없음)<input id="eS" inputmode="numeric" value="' + (v.stock == null ? '' : v.stock) + '"></label></div>' +
      '<label>설명(없어도 됩니다)<textarea id="eD" rows="2" maxlength="500">' + esc(v.note) + '</textarea></label><label class="chk"><input type="checkbox" id="eO"' + (v.on_sale ? ' checked' : '') + '>마켓에 보이기</label>' +
      '<p class="err" role="alert"></p><div class="go"><button type="button" class="tm-btn line" data-close>닫기</button><button type="button" class="tm-btn" id="eSv">저장</button></div>', function (d) {
        var q = function (s) { return d.querySelector(s); }, er = q('.err'), sv = q('#eSv');
        var show = function () { q('#eP').innerHTML = pic(img, '사진 없음'); q('#ePt').textContent = img ? '사진 바꾸기' : '사진 고르기'; }; show(); splitLink(q('#eL'), q('#eN'));
        q('#eF').onchange = function () {
          var f = this.files[0]; this.value = ''; if (!f) return; er.textContent = ''; sv.disabled = true; q('#ePt').textContent = '올리는 중…';
          window.ChurchUpload.upload(f, { folder: 'ss-market' }).then(function (r) { img = r.url; }, function (e) { er.textContent = e.message; }).then(function () { sv.disabled = false; show(); });
        };
        sv.onclick = function () {
          run(sv, function () { return rpc('ss_market_save', { p_id: p ? p.id : null, p: { name: q('#eN').value, price: q('#eA').value.replace(/[,\s]/g, ''), stock: q('#eS').value.replace(/[,\s]/g, ''), note: q('#eD').value, link: q('#eL').value, image: img, on_sale: q('#eO').checked, wish: w ? String(w.id) : '' } }); })
            .then(function () { shut(); load(); }).catch(quiet);
        };
      });
  }

  /* ── 누르기 ── */
  var by = function (a, id) { return a.filter(function (x) { return String(x.id) === id; })[0]; };
  root.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
    if ('go' in d) { location.hash = d.go; return; }
    if (d.who) { who = d.who; try { sessionStorage.setItem('tm_who', who); } catch (x) { } shop(); return; }
    if (d.p) return product(by(H.products, d.p));
    if ('money' in d) return money(); if ('wish' in d) return wish(); if ('new' in d) return edit();
    if (d.edit) return edit(by(M.products, d.edit)); if (d.add) return edit(null, by(M.wishes, d.add));
    if (d.drop) run(b, function () { return rpc('ss_market_wish_drop', { p_wish: +d.drop }); }).then(load).catch(quiet);
    if (d.seen) run(b, function () { return rpc('ss_market_wish_set', { p_wish: +d.seen, p_status: 'closed' }); }).then(load).catch(quiet);
    if (d.cancel || d.set === 'cancelled') {
      var o = by(d.cancel ? me().orders : M.orders, d.cancel || d.o);
      open('<h3 class="f">' + esc(o.name) + '</h3><p>취소하고 ' + num(o.price) + '달란트를 돌려받습니다.</p><p class="err" role="alert"></p><div class="go"><button type="button" class="tm-btn line" data-close>닫기</button><button type="button" class="tm-btn" id="cY">취소하기</button></div>'.replace('돌려받습니다', d.cancel ? '돌려받습니다' : '돌려줍니다'), function (x) {
        x.querySelector('#cY').onclick = function () { run(this, function () { return d.cancel ? rpc('ss_market_cancel', { p_order: o.id }) : rpc('ss_market_order_set', { p_order: o.id, p_status: 'cancelled' }); }).then(function () { shut(); load(); }).catch(quiet); };
      });
    } else if (d.set) run(b, function () { return rpc('ss_market_order_set', { p_order: +d.o, p_status: d.set }); }).then(load).catch(quiet);
  });

  /* ── 열기 ── */
  function isManage() { return location.hash === '#manage'; }
  function msg(t, login) {
    root.innerHTML = '<div class="tm-head"><h1>달란트 마켓</h1></div><p class="tm-note">' + esc(t) + '</p>' + (login ? '<p style="margin-top:22px"><button type="button" class="tm-btn" id="tmLogin">로그인</button></p>' : '');
    var b = document.getElementById('tmLogin'); if (b) b.onclick = function () { var x = document.getElementById('authModal'); if (x) { x.hidden = false; document.body.style.overflow = 'hidden'; } else location.href = 'home.html'; };
  }
  function load() {
    if (!sess()) { msg('주일학교 학생과 부모님이 로그인하면 달란트로 살 수 있습니다.', true); return Promise.resolve(); }
    var mng = isManage();
    return Promise.all([mng ? rpc('ss_market_manage') : rpc('ss_market_home'), mng ? null : rpc('play_shop_home').catch(function () { return null; })]).then(function (r) {
      if (mng !== isManage()) return; if (mng) { M = r[0]; manage(); } else { H = r[0]; G = r[1]; shop(); }
    }).catch(function (e) {
      if (e.status === 401) msg('로그인이 풀렸습니다. 다시 로그인해 주세요.', true);
      else if (e.code === '42501') msg(mng ? '주일학교 부장 선생님만 볼 수 있습니다.' : '정회원 계정으로 로그인하면 볼 수 있습니다.');
      else if (e.status === 404) msg('마켓을 준비하고 있습니다.'); else msg(e.message);
    });
  }
  window.addEventListener('hashchange', function () { shut(); window.scrollTo(0, 0); load(); });
  var was = !!sess(); setInterval(function () { var n = !!sess(); if (n !== was) { was = n; load(); } }, 2000);   // 이 화면에서 로그인 · 로그아웃하면 다시 그린다
  load();
})();
