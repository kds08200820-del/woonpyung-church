/* play-room.js — 성경 놀이터의 게임이 함께 쓰는 것 (2027-01-02 담임목사 지시)
 * 방 목록 · 개설 · 참여는 놀이터(playground.html)가 맡고, 게임은 아래만 쓴다. 서버: supabase/20270103_0010_playground.sql
 *   PlayRoom.gate()                 정회원만. 막히면 { title, message } 로 알린다
 *   PlayRoom.arrive('게임id')       주소에 ?room=코드 가 없으면 null(혼자 하기), 있으면 아래 room
 *   room.role 'host'|'guest'|'watch' · opt(고른 것의 번호) · names { host, guest } · round · seed · over(지금 판이 끝났는가)
 *   room.send(상태, 급함)           겨루는 사람의 상태를 통째로(2KB 아래). 0.5초에 한 번으로 묶인다. 쌓인 값으로 보낼 것 — 몇 번 빠져도 어긋나지 않게
 *   room.onState(function(who, 상태)) · onSeats(f) 사람이 들고 남 · onRound(f(판 번호, 씨앗수)) · onSay(f({sid,name,role,text})) · onClosed(f(까닭))
 *   room.onShort(f)                 내 데나리온(참가비)이 모자라 판이 시작되지 못했다. leave() 하고 달란트 마켓(talent-market.html)과 혼자 하기로 갈 길을 보일 것. 받지 않으면 놀이터로 돌려보내 거기서 알린다
 *   room.away('host'|'guest') 소식이 끊겼는가 · online() 나는 이어져 있는가
 *   room.start() 판 시작(연 사람만) · done(판 번호, 'win'|'lose'|'draw') · say(글)→막힌 까닭 또는 '' · sit() 구경하다 빈자리에 앉기 · leave()
 * 콘솔: [play-room.js] v20270103pg2 */
console.log('[play-room.js] v20270103pg2');
window.PlayRoom = (function () {
  'use strict';
  /* ── 로그인 · 서버 ── (js/ss-game.js 와 같은 방식) */
  var SB = String(window.SUPABASE_URL || '').replace(/\/$/, ''), AK = window.SUPABASE_ANON_KEY || '';
  var KEY = ''; try { KEY = 'sb-' + new URL(SB).hostname.split('.')[0] + '-auth-token'; } catch (e) { }
  function sess() { try { var s = JSON.parse(localStorage.getItem(KEY)); s = s && s.currentSession || s; return s && s.access_token ? s : null; } catch (e) { return null; } }
  var refreshing = null;
  function refresh() {
    if (refreshing) return refreshing;
    if (sb) { refreshing = sb.auth.refreshSession().then(function (r) { if (r.error) throw new Error('login'); }); refreshing.then(function () { refreshing = null; }, function () { refreshing = null; }); return refreshing; }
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
  function rpc(name, args, again, keep) {
    var s = sess(); if (!s) return Promise.reject(Object.assign(new Error('login'), { status: 401 }));
    return fetch(SB + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: AK, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}), keepalive: !!keep }).then(function (r) {
      if (r.status === 401 && !again) return refresh().then(function () { return rpc(name, args, true, keep); });
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } if (!r.ok) throw Object.assign(new Error(j && j.message || '연결이 잘 되지 않습니다'), { status: r.status, code: j && j.code }); return j; });
    });
  }
  /* ── 들어올 수 있는가 ── 정회원 · 관리자만(서버 ss_game_home 이 가린다). 막히면 { title, message } 로 알린다 */
  function no(t, m) { return Object.assign(new Error(m), { title: t }); }
  function gate() {
    return rpc('ss_game_home').then(function (h) {
      if (!h || !h.open && !h.admin) throw no('준비하고 있습니다', '조금 뒤에 다시 들어와 주세요.');
      return h;
    }).catch(function (e) {
      if (e.title) throw e;
      if (e.status === 401 || e.message === 'login') throw no('로그인이 필요합니다', '홈페이지에서 로그인한 뒤 다시 들어와 주세요.');
      if (e.status === 403 || e.code === '42501') throw no('정회원만 할 수 있습니다', '교적과 이어진 정회원 계정으로 로그인해 주세요.');
      throw no('연결이 잘 되지 않습니다', '잠시 뒤에 다시 열어 주세요.');
    });
  }

  /* ── 방 ── */
  var sb = null, sbAsk = null;
  function client() {
    if (sb) return Promise.resolve(sb);
    return sbAsk || (sbAsk = new Promise(function (ok, bad) {
      if (window.supabase) return ok();
      var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'; s.onload = function () { ok(); }; s.onerror = function () { sbAsk = null; bad(new Error('연결이 잘 되지 않습니다')); }; document.head.appendChild(s);
    }).then(function () { return sb = window.supabase.createClient(SB, AK); }));
  }
  function me(v) { try { if (v !== undefined) sessionStorage.setItem('play_me', v); return sessionStorage.getItem('play_me') || ''; } catch (e) { return ''; } }
  function seat(v) { try { if (v === null) sessionStorage.removeItem('play_seat'); else if (v) sessionStorage.setItem('play_seat', JSON.stringify(v)); return JSON.parse(sessionStorage.getItem('play_seat')); } catch (e) { return null; } }
  function go(game, code) { location.href = game.info.page + '?room=' + code; }
  var EVERY = 500, IDLE = 4000, SILENT = 11000, BEAT = 15000;

  function Room(code, member, j) {
    var R = { code: code, member: member, role: j.role, sid: j.sid, opt: j.opt, game: j.game, round: j.round, seed: j.seed, over: j.done || !j.round, seats: j.seats, names: {} };
    var on = { state: [], seats: [], round: [], say: [], closed: [], short: [] }, mine = {}, sentAt = 0, seq = 0, waitT = 0, syncT = 0, live = false, shut = false, ch = null, timers = [];
    var tab = Math.random().toString(36).slice(2, 8), heard = {}, last = R.last = {};
    function tell(k, a, b) { on[k].forEach(function (f) { f(a, b); }); }
    ['State', 'Seats', 'Round', 'Say', 'Closed', 'Short'].forEach(function (n) { R['on' + n] = function (f) { on[n.toLowerCase()].push(f); return R; }; });
    function of(role) { return R.seats.filter(function (s) { return s.role === role; })[0]; }
    function name() { R.names = { host: (of('host') || {}).name || '', guest: (of('guest') || {}).name || '' }; }
    name();
    function setRound(n, seed, over) { if (n > R.round) { R.round = n; R.seed = seed; R.over = !!over; tell('round', n, seed); } else if (n === R.round && over) R.over = true; }
    function lack(w) { if (!shut && (w || []).indexOf(R.role) < 0) return; if (on.short.length) return tell('short'); R.leave().then(function () { location.replace('playground.html#short'); }); }
    function take(x) {
      if (shut) return;
      var was = of('host') && of('host').sid + '/' + (of('guest') || {}).sid; R.seats = x.seats; name(); if (x.role) R.role = x.role;
      ['host', 'guest'].forEach(function (w) { if (heard[w] && (!of(w) || of(w).sid !== heard[w].sid)) { delete heard[w]; delete last[w]; } });
      if (x.closed) return end('방이 닫혔습니다');
      setRound(x.round, x.seed, x.done); tell('seats', R, was);
    }
    function beat(hi) {
      if (shut || document.hidden && !hi) return Promise.resolve();
      return rpc('play_beat', { p_code: code, p_member: member, p_hi: !!hi }).then(take, function (e) { if (e.code === '42501') end('오래 자리를 비워 방에서 나왔습니다'); });
    }
    function end(why) { if (shut) return; stop(); tell('closed', why); }
    function stop() { shut = true; timers.forEach(clearInterval); clearTimeout(waitT); clearTimeout(syncT); document.removeEventListener('visibilitychange', eyes); seat(null); if (ch) sb.removeChannel(ch); }
    function put() {
      clearTimeout(waitT); waitT = 0; if (shut || !live || R.role === 'watch' || R.seats.length < 2) return; sentAt = Date.now();
      ch.send({ type: 'broadcast', event: 's', payload: { r: R.role, k: R.sid, t: tab, i: ++seq, v: document.hidden ? 1 : 0, s: mine } });
    }
    R.send = function (s, now) { mine = s; var w = sentAt + EVERY - Date.now(); if (now || w <= 0) put(); else if (!waitT) waitT = setTimeout(put, w); };
    function hear(p) {
      if (!p || p.r !== 'host' && p.r !== 'guest' || p.r === R.role || typeof p.s !== 'object' || !p.s) return;
      var s = of(p.r); if (!s || s.sid !== p.k) return soon();
      var h = heard[p.r]; if (h && h.t === p.t && p.i <= h.i) return;
      heard[p.r] = { sid: p.k, t: p.t, i: p.i, at: Date.now(), hid: !!p.v }; last[p.r] = p.s; tell('state', p.r, p.s);
    }
    function soon() { if (!syncT) syncT = setTimeout(function () { syncT = 0; beat(); put(); }, 100 + Math.random() * 200); }   // 여러 기기가 한꺼번에 묻지 않게 조금씩 어긋나게
    function eyes() { put(); if (!document.hidden) beat(); }
    R.away = function (w) { var h = heard[w]; return !h || h.hid || Date.now() - h.at > SILENT; };
    R.online = function () { return live && navigator.onLine !== false; };
    R.start = function () { return rpc('play_round', { p_code: code, p_member: member, p_from: R.round }).then(function (x) { if (x.short) return lack(x.short); setRound(x.round, x.seed); }); };
    R.done = function (n, res) {
      var at = [4000, 8000, 12000, 16000];   // 이긴 쪽의 말은 상대가 사라진 뒤에야 적히므로 몇 번 더 알린다
      return (function ask() {
        return rpc('play_done', { p_code: code, p_member: member, p_round: n, p_result: res }, false, true).catch(function () { return 'wait'; }).then(function (r) {
          if (r !== 'wait' || res === 'draw' || !at.length || R.round !== n) return r; return new Promise(function (ok) { setTimeout(ok, at.shift()); }).then(ask);
        });
      })();
    };
    R.say = function (t) { return rpc('play_say', { p_code: code, p_member: member, p_text: t }).catch(function () { return '보내지 못했습니다'; }); };
    R.sit = function () { return rpc('play_enter', { p_code: code, p_member: member, p_want: 'guest' }).then(function () { location.reload(); }); };
    R.leave = function () { if (shut) return Promise.resolve(); stop(); return rpc('play_leave', { p_code: code, p_member: member }, false, true).catch(function () { }); };
    R.open = function () {
      return client().then(function () { return sb.auth.getSession(); }).then(function () { return sb.realtime.setAuth(); }).then(function () {
        ch = sb.channel('play:' + code, { config: { private: true, broadcast: { self: false, ack: false } } });
        ch.on('broadcast', { event: 's' }, function (m) { hear(m.payload); }).on('broadcast', { event: 'seats' }, soon)
          .on('broadcast', { event: 'round' }, function (m) { setRound(m.payload.round, m.payload.seed); }).on('broadcast', { event: 'short' }, function (m) { lack(m.payload.short); }).on('broadcast', { event: 'say' }, function (m) { tell('say', m.payload); });
        ch.subscribe(function (st) { live = st === 'SUBSCRIBED'; if (live && !shut) beat(true).then(put); });
        timers.push(setInterval(beat, BEAT), setInterval(function () { if (Date.now() - sentAt > IDLE - 200) put(); }, 1000)); document.addEventListener('visibilitychange', eyes); seat({ code: code, member: member });
        return R;
      });
    };
    return R;
  }
  function arrive(game) {
    var code = new URLSearchParams(location.search).get('room'); if (!/^[a-z0-9]{6}$/.test(code || '')) return Promise.resolve(null);
    var m = me(); if (!m) { location.replace('playground.html'); return new Promise(function () { }); }
    return rpc('play_enter', { p_code: code, p_member: m, p_want: null }).then(function (j) {
      if (j.game !== game) throw new Error('다른 게임의 방입니다'); return Room(code, m, j).open();
    }).catch(function (e) { seat(null); throw Object.assign(no('방에 들어가지 못했습니다', e.message), { room: true }); });
  }
  // 놀이터로 돌아오면 앉아 있던 자리를 비운다
  function quit() { var s = seat(); if (!s) return Promise.resolve(); seat(null); return rpc('play_leave', { p_code: s.code, p_member: s.member }).catch(function () { }); }
  return { rpc: rpc, sess: sess, gate: gate, arrive: arrive, me: me, go: go, quit: quit };
})();
