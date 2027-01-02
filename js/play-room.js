/* play-room.js — 성경 놀이터의 게임이 함께 쓰는 것 (2027-01-02 담임목사 지시)
 * 지금은 들어올 수 있는지(PlayRoom.gate)와 서버 부르기(PlayRoom.rpc)까지. 방 · 구경 · 채팅은 놀이터와 함께 이어진다.
 * 콘솔: [play-room.js] v20270102nb1 */
console.log('[play-room.js] v20270102nb1');
window.PlayRoom = (function () {
  'use strict';
  /* ── 로그인 · 서버 ── (js/ss-game.js 와 같은 방식) */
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
  return { rpc: rpc, sess: sess, gate: gate };
})();
