/* env-request.js — 이름 넣은 감사헌금 봉투 신청 (2026-12-07 담임목사: "감사헌금 봉투로 · 신청란도")
   "개인이 자신의 이름이 들어간 공용 헌금봉투 인쇄를 신청… 개인의 이름과 qr 코드가 관리자에서 생성되어 인쇄되고 기록에 남겨
    다음에 신청하면 바로 뽑을 수 있도록" · "인쇄는 매월 25일 마감. 익월 둘째 주 배포"
   · "공용 헌금봉투만 신청 가능합니다. 시안이 보여지도록" — 성도 신청은 공용 하나. 이름을 넣은 시안을 바로 보여 준다.
     (다른 봉투는 재정관리 ▸ 인쇄에서 재정부가 만든다. 예전 신청 기록은 그대로 보인다.)
   · "교회행정에 헌금 봉투 신청 란 … 그곳으로 이동" — 신청 화면은 교회행정 ▸ 헌금봉투 신청(env-request.html), 대시보드 상단은 그리로 가는 칸.
   · 재정부는 재정관리 ▸ 인쇄 ▸ 헌금봉투 신청에서 이름 · QR 을 넣어 인쇄한다(js/finance-reports.js envreq).
   DB: supabase/20261207_1200_fin_env_reqs_all.sql (fin_envreq_submit3, 내 신청만 보기)
*/
window.EnvReq = (function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sess() {
    try {
      var ref = new URL(window.SUPABASE_URL).hostname.split('.')[0];
      var s = JSON.parse(localStorage.getItem('sb-' + ref + '-auth-token') || 'null');
      return s && s.currentSession ? s.currentSession : s;
    } catch (e) { return null; }
  }
  function api(path, body) {
    var s = sess();
    return fetch(window.SUPABASE_URL + '/rest/v1/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + (s && s.access_token), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = t; } if (!r.ok) { var er = new Error((j && (j.message || j.hint)) || ('HTTP ' + r.status)); er.status = r.status; er.code = j && j.code; throw er; } return j; }); });
  }
  var ST = { open: ['인쇄 기다림', '#B26A00'], printed: ['인쇄됨', '#1565C0'], done: ['받으심', '#2E7D32'], rejected: ['반려', '#898885'] };
  var KIND = { single: '개인용', couple: '부부용' };
  // 회비 봉투도 신청(2026-12-07 담임목사: "권사회비, 남전도회비, 여전도회비." · "구제선교위원회 회비")
  var SEASON_SHORT = { '부활절 감사헌금': '부활절', '맥추절 감사헌금': '맥추절', '추수감사주일 감사 헌금': '추수감사주일', '성탄절 감사헌금': '성탄절', '신년감사헌금': '신년', '송구영신 감사 헌금': '송구영신', '명절 가정예배 헌금': '명절 가정예배' };
  function seName(x) { return SEASON_SHORT[x] || x; }
  function what(r) {
    var o = r.opts || {};
    if (r.env === 'season') return (seName(o.item) || '절기헌금') + ' · ' + (KIND[r.kind] || r.kind);
    if (r.env === 'hoebi') return (r.org || '') + ' 회비 봉투';
    if (r.env === 'monthly') return '월정 ' + (o.item || '') + ' · ' + (KIND[r.kind] || r.kind);
    if (r.env === 'baptism') return '세례교인 의무금';
    if (r.env === 'ilcheon') return '일천번기도';
    return (r.env === 'special' ? '특별헌금 · ' : '감사헌금 봉투 · ') + (KIND[r.kind] || r.kind);
  }
  // 마감 묶음: 25일까지는 이번 달, 26일부터는 다음 달 → 그다음 달 둘째 주에 나눠 줌
  function batchOf(d) { d = d || new Date(); var y = d.getFullYear(), m = d.getMonth() + 1; if (d.getDate() > 25) { m++; if (m > 12) { m = 1; y++; } } return y + '-' + ('0' + m).slice(-2); }
  function batchText(b) {
    var p = String(b || '').split('-'), y = Number(p[0]), m = Number(p[1]); if (!y || !m) return '';
    var nm = m === 12 ? 1 : m + 1;
    return m + '월 25일 마감 → ' + nm + '월 둘째 주에 나눠 드립니다';
  }

  var QTYS = [10, 20, 30, 50, 100];
  // 시안: 실제 인쇄 시안(data/envelopes/common.html)에 입력한 이름을 넣어 보여 준다. QR 은 자리만(재정부가 인쇄할 때 넣는다).
  var tplP = null;
  function template() {
    if (!tplP) tplP = fetch('data/envelopes/common.html', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
    return tplP.catch(function (e) { tplP = null; throw e; });
  }
  function sampleHtml(t, n1, n2) {
    var doc = new DOMParser().parseFromString(t, 'text/html');
    var rows = doc.querySelectorAll('.who .rows .row .boxes');
    function fill(box, name) {
      if (!box) return;
      var chars = Array.from(String(name || '').replace(/\s/g, '')), cells = box.querySelectorAll('i');
      for (var i = cells.length; i < chars.length; i++) box.appendChild(doc.createElement('i'));
      Array.prototype.forEach.call(box.querySelectorAll('i'), function (c, i) { c.textContent = chars[i] || ''; c.classList.add('fill'); });
    }
    fill(rows[0], n1);
    if (n2 === null) { var row = rows[1] && rows[1].closest('.row'); if (row) row.parentNode.removeChild(row); } else fill(rows[1], n2);
    var who = doc.querySelector('.who');
    if (who) {
      var q = doc.createElement('div'); q.textContent = '내 QR';
      q.style.cssText = 'width:24mm;height:24mm;flex:none;margin-left:auto;margin-right:1mm;align-self:center;border:.4mm dashed #777;display:flex;align-items:center;justify-content:center;font-size:4mm;color:#777';
      who.appendChild(q);
    }
    var st = doc.createElement('style');
    st.textContent = '@media screen{html,body{margin:0!important;padding:0!important;background:#fff!important;overflow:hidden}.sheet{margin:0!important;box-shadow:none!important}}';
    doc.head.appendChild(st);
    return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  }

  function mount(el) {
    if (!window.SUPABASE_URL || !sess()) { el.innerHTML = '<div class="er-card er-empty">로그인한 뒤 이용해 주세요. 위쪽 「로그인」을 눌러 주세요.</div>'; return false; }
    var st = { kind: 'single', n1: '', n2: '', qty: 30, memo: '', mine: [] };
    var meta = (sess().user || {}).user_metadata || {};
    st.n1 = String(meta.name || meta.full_name || '').replace(/\s/g, '').slice(0, 8);
    // 시안은 약 절반 크기(105×220mm = 397×831px × 0.55)
    function sample() {
      var f = el.querySelector('#er_prev'); if (!f) return;
      template().then(function (t) { f.srcdoc = sampleHtml(t, st.n1, st.kind === 'couple' ? st.n2 : null); })
        .catch(function () { var w = el.querySelector('#er_prevw'); if (w) w.innerHTML = '<img src="data/envelopes/common.png" alt="감사헌금 봉투 시안" style="width:100%;display:block">'; });
    }
    function draw(note) {
      var last = st.mine.filter(function (r) { return !r.env || r.env === 'common'; })[0];
      el.innerHTML = '<div style="display:flex;gap:22px;flex-wrap:wrap;align-items:flex-start">' +
        '<div style="flex:none;margin:0 auto"><div style="font-size:.8rem;color:#898885;margin-bottom:4px">시안 (감사헌금 봉투 105×220mm)</div>' +
          '<div id="er_prevw" style="width:220px;height:461px;overflow:hidden;border:1px solid #D9D8D5;background:#fff"><iframe id="er_prev" title="내 헌금봉투 시안" scrolling="no" tabindex="-1" style="width:397px;height:832px;border:0;transform:scale(.554);transform-origin:0 0;display:block"></iframe></div></div>' +
        '<div style="flex:1;min-width:250px">' +
          '<p style="margin:0 0 10px;font-size:.88rem;color:#565552;line-height:1.7">매월 <b>25일 마감</b> · 다음 달 <b>둘째 주</b>에 나눠 드립니다.<br>지금 신청하시면 <b>' + esc(batchText(batchOf())) + '</b>.</p>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' + ['single', 'couple'].map(function (k) {
            return '<label style="border:1px solid ' + (st.kind === k ? '#111' : '#D9D8D5') + ';padding:8px 14px;cursor:pointer;font-weight:700;background:' + (st.kind === k ? '#111;color:#fff' : '#fff') + '"><input type="radio" name="er_k" value="' + k + '"' + (st.kind === k ? ' checked' : '') + ' style="display:none">' + KIND[k] + '<small style="font-weight:400;margin-left:6px">' + (k === 'single' ? '내 이름만' : '나 + 배우자 이름') + '</small></label>';
          }).join('') + '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px">' +
          '<label style="font-size:.8rem">이름<input id="er_n1" value="' + esc(st.n1) + '" maxlength="8" placeholder="본인 이름" style="width:100%"></label>' +
          (st.kind === 'couple' ? '<label style="font-size:.8rem">배우자 이름<input id="er_n2" value="' + esc(st.n2) + '" maxlength="8" placeholder="배우자 이름" style="width:100%"></label>' : '') +
          '<label style="font-size:.8rem">장수<select id="er_q" style="width:100%">' + QTYS.map(function (n) { return '<option value="' + n + '"' + (n === st.qty ? ' selected' : '') + '>' + n + '장</option>'; }).join('') + '</select></label>' +
          '<label style="font-size:.8rem;grid-column:1/-1">남길 말(선택)<input id="er_m" value="' + esc(st.memo) + '" maxlength="300" placeholder="예: 다음 달에 꼭 받고 싶어요" style="width:100%"></label></div>' +
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px"><button type="button" class="btn btn-solid" data-act="send" style="padding:7px 16px">신청하기</button>' +
          (last ? '<button type="button" class="btn btn-line" data-act="again" style="padding:7px 12px">지난번과 같게 (' + esc(last.name1 + (last.name2 ? ' · ' + last.name2 : '') + ' · ' + last.qty + '장') + ')</button>' : '') +
          '<span id="er_msg" style="font-size:.86rem"></span></div>' +
          (note ? '<p style="color:#2E7D32;margin:10px 0 0">' + esc(note) + '</p>' : '') +
        '</div></div>' +
        (st.mine.length ? '<div style="margin-top:16px"><div style="font-size:.8rem;color:#898885;margin:4px 0">내 신청</div>' + st.mine.map(function (r) {
          var s = ST[r.status] || [r.status, '#555'];
          return '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:baseline;padding:5px 0;border-top:1px solid #F2F1EE;font-size:.86rem"><b style="color:' + s[1] + ';min-width:70px">' + s[0] + '</b>' +
            '<span>' + esc(String(r.created_at).slice(0, 10)) + ' · ' + esc(what(r)) + ' · ' + esc(r.name1 + (r.name2 ? ' · ' + r.name2 : '')) + ' · ' + r.qty + '장</span>' +
            (r.status === 'open' ? '<small style="color:#898885">' + esc(batchText(r.batch)) + '</small>' : '') +
            (r.reply ? '<span style="color:#565552">— 재정부: ' + esc(r.reply) + '</span>' : '') + '</div>';
        }).join('') + '</div>' : '');
      wire(); sample();
    }
    function q(s) { return el.querySelector(s); }
    function keep() { var a = q('#er_n1'), b = q('#er_n2'), c = q('#er_q'), d = q('#er_m'); if (a) st.n1 = a.value; if (b) st.n2 = b.value; if (c) st.qty = Number(c.value); if (d) st.memo = d.value; }
    function wire() {
      Array.prototype.forEach.call(el.querySelectorAll('input[name=er_k]'), function (r) { r.onchange = function () { keep(); st.kind = r.value; draw(); }; });
      ['#er_n1', '#er_n2'].forEach(function (s) { var x = q(s); if (x) x.oninput = function () { keep(); sample(); }; });
      var ag = q('[data-act=again]'); if (ag) ag.onclick = function () { var l = st.mine.filter(function (r) { return !r.env || r.env === 'common'; })[0]; st.kind = l.kind; st.n1 = l.name1; st.n2 = l.name2 || ''; st.qty = l.qty; draw(); };
      var sd = q('[data-act=send]'); if (sd) sd.onclick = function () {
        keep();
        var m = q('#er_msg'); m.style.color = '#898885'; m.textContent = '보내는 중…'; sd.disabled = true;
        var two = st.kind === 'couple';
        api('rpc/fin_envreq_submit3', { p_env: 'common', p_org: null, p_kind: two ? 'couple' : 'single', p_name1: st.n1, p_name2: two ? st.n2 : null, p_qty: st.qty, p_memo: st.memo, p_opts: {} })
          .then(function (r) { st.memo = ''; return mine().then(function () { draw('✓ 신청했습니다. ' + batchText(r && r.batch) + '.'); }); })
          .catch(function (e) { sd.disabled = false; m.style.color = '#C62828'; m.textContent = (e.code === 'PGRST202' || e.status === 404) ? '신청 기능을 준비하고 있습니다.' : e.message; });
      };
    }
    function mine() {
      var uid = (sess().user || {}).id; if (!uid) return Promise.resolve();
      return api('fin_env_reqs?select=id,created_at,env,org,opts,kind,name1,name2,qty,status,reply,batch&requester_uid=eq.' + uid + '&order=created_at.desc&limit=12')
        .then(function (rows) { st.mine = rows || []; if (st.mine[0] && !st.n1) st.n1 = st.mine[0].name1; }).catch(function () { st.mine = []; });
    }
    draw(); mine().then(function () { keep(); draw(); });
    return true;
  }

  // 대시보드: 상단(환영 인사 바로 아래)에 신청 화면으로 가는 칸
  function dash() {
    var top = document.getElementById('erTop');
    if (!top || !window.SUPABASE_URL || !sess()) return false;
    if (document.getElementById('erBox')) return true;
    var box = document.createElement('div');
    box.id = 'erBox';
    box.style.cssText = 'display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 22px;padding:12px 18px;border:1px solid #D9D8D5;border-radius:2px;background:#FDFCF9;font-size:.92rem';
    box.innerHTML = '<img src="data/envelopes/common.png" alt="" style="width:34px;height:auto;flex:none">' +
      '<span style="flex:1;min-width:180px"><b>내 이름이 들어간 감사헌금 봉투</b><br><small style="color:#898885">매월 25일 마감 · 다음 달 둘째 주 배부</small></span>' +
      '<a class="btn btn-solid" href="env-request.html" style="padding:7px 16px">감사헌금 봉투 신청 →</a>';
    top.appendChild(box);
    return true;
  }
  if (/dashboard/.test(location.pathname)) {
    var tries = 0;
    (function wait() { if (dash() || ++tries > 120) return; setTimeout(wait, 500); })();
  }
  return { mount: mount, batchOf: batchOf, batchText: batchText };
})();
