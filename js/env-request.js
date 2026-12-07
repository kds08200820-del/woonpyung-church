/* env-request.js — 이름 넣은 헌금봉투 맞춤 신청, 여섯 봉투 모두 (2026-12-07 담임목사)
   "개인이 자신의 이름이 들어간 공용 헌금봉투 인쇄를 신청할 수 있도록. 교회행정에 공용헌금봉투 신청하기에서 이름, 부부용 등을 선택하여
    신청하면 개인의 이름과 qr 코드가 관리자에서 생성되어 인쇄되고 기록에 남겨 다음에 신청하면 바로 뽑을 수 있도록. 대시보드에서도."
   "인쇄는 매월 25일 마감. 익월 둘째 주 배포"
   · 교회행정 ▸ 공용헌금봉투 신청(env-request.html) 과 대시보드 「헌금」 아래에 같은 신청 칸이 붙는다.
   · 재정부는 재정관리 ▸ 인쇄 ▸ 헌금봉투 신청에서 이름 · QR 을 넣어 인쇄한다(js/finance-reports.js envreq).
   DB: supabase/20261207_1000_fin_env_reqs.sql (fin_envreq_submit, 내 신청만 보기)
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
  var ORGS = ['권사회', '남전도회', '여전도회', '구제선교위원회'];
  // 「공용 헌금 등 모든 헌금 봉투에 개인 맞춤형 제작이 가능하도록」(2026-12-07 담임목사)
  var SEASONS = ['부활절 감사헌금', '맥추절 감사헌금', '추수감사주일 감사 헌금', '성탄절 감사헌금', '신년감사헌금', '송구영신 감사 헌금', '명절 가정예배 헌금'];
  // 「절기헌금은 절기 이름만 써 주세요」(2026-12-07 담임목사) — 화면 · 봉투에는 절기 이름만, 저장 값(신청 기록)은 그대로
  var SEASON_SHORT = { '부활절 감사헌금': '부활절', '맥추절 감사헌금': '맥추절', '추수감사주일 감사 헌금': '추수감사주일', '성탄절 감사헌금': '성탄절', '신년감사헌금': '신년', '송구영신 감사 헌금': '송구영신', '명절 가정예배 헌금': '명절 가정예배' };
  function seName(x) { return SEASON_SHORT[x] || x; }
  var ENVS = [['common', '공용 헌금봉투', '이름 · QR'], ['season', '절기헌금', '부활절 · 추수 · 성탄 등'], ['monthly', '월정 헌금봉투', '십일조 · 건축 · 선교'], ['special', '특별헌금', '이름'],
    ['baptism', '세례교인 의무금', '한 사람씩'], ['hoebi', '회비 봉투', '기관 선택'], ['ilcheon', '일천번기도', '기도제목 · 말씀']];
  var ITEMS = ['십일조', '건축헌금', '선교헌금'];
  function coupleOk(env) { return env === 'common' || env === 'monthly' || env === 'special' || env === 'season'; }
  function qtys(env) { return env === 'common' ? [10, 20, 30, 50, 100] : [1, 2, 3, 5]; }
  function what(r) {
    var o = r.opts || {};
    if (r.env === 'season') return (seName(o.item) || '절기헌금') + ' · ' + (KIND[r.kind] || r.kind);
    if (r.env === 'hoebi') return (r.org || '') + ' 회비 봉투';
    if (r.env === 'monthly') return '월정 ' + (o.item || '') + ' · ' + (KIND[r.kind] || r.kind);
    if (r.env === 'baptism') return '세례교인 의무금';
    if (r.env === 'ilcheon') return '일천번기도';
    return (r.env === 'special' ? '특별헌금 · ' : '공용 헌금봉투 · ') + (KIND[r.kind] || r.kind);
  }
  // 마감 묶음: 25일까지는 이번 달, 26일부터는 다음 달 → 그다음 달 둘째 주에 나눠 줌
  function batchOf(d) { d = d || new Date(); var y = d.getFullYear(), m = d.getMonth() + 1; if (d.getDate() > 25) { m++; if (m > 12) { m = 1; y++; } } return y + '-' + ('0' + m).slice(-2); }
  function batchText(b) {
    var p = String(b || '').split('-'), y = Number(p[0]), m = Number(p[1]); if (!y || !m) return '';
    var nm = m === 12 ? 1 : m + 1;
    return m + '월 25일 마감 → ' + nm + '월 둘째 주에 나눠 드립니다';
  }

  function mount(el, opt) {
    opt = opt || {};
    if (!window.SUPABASE_URL || !sess()) { if (opt.page) el.innerHTML = '<div class="er-card er-empty">로그인한 뒤 이용해 주세요. 위쪽 「로그인」을 눌러 주세요.</div>'; return false; }
    var st = { open: !!opt.page, env: 'common', org: '', item: '십일조', jik: '', t: '', per: '', v: '', season: '', kind: 'single', n1: '', n2: '', qty: 30, memo: '', mine: [] };
    var meta = (sess().user || {}).user_metadata || {};
    st.n1 = String(meta.name || meta.full_name || '').replace(/\s/g, '').slice(0, 8);
    function draw(note) {
      var last = st.mine[0];
      el.innerHTML = (opt.page ? '' : '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span><b>내 이름이 들어간 헌금봉투</b>를 받고 싶으신가요?</span>' +
          '<button type="button" class="btn btn-line" data-act="tg" style="padding:5px 12px;font-size:.85rem">' + (st.open ? '닫기' : '봉투 신청') + '</button></div>') +
        (st.open ? '<div style="margin-top:' + (opt.page ? 0 : 10) + 'px">' +
          '<p style="margin:0 0 10px;font-size:.86rem;color:#565552;line-height:1.7">매월 <b>25일 마감</b> · 다음 달 <b>둘째 주</b>에 나눠 드립니다. 지금 신청하시면 <b>' + esc(batchText(batchOf())) + '</b>.</p>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">' + ENVS.map(function (e) {
            return '<label style="border:1px solid ' + (st.env === e[0] ? '#111' : '#D9D8D5') + ';padding:8px 14px;cursor:pointer;font-weight:700;background:' + (st.env === e[0] ? '#111;color:#fff' : '#fff') + '"><input type="radio" name="er_e" value="' + e[0] + '"' + (st.env === e[0] ? ' checked' : '') + ' style="display:none">' + e[1] + '<small style="font-weight:400;margin-left:6px">' + e[2] + '</small></label>';
          }).join('') + '</div>' +
          (st.env === 'season' ? '<div style="margin-bottom:10px"><label style="font-size:.8rem">절기 <select id="er_s"><option value="">일곱 절기(표시해 쓰기)</option>' + SEASONS.map(function (x) { return '<option value="' + x + '"' + (x === st.season ? ' selected' : '') + '>' + seName(x) + '</option>'; }).join('') + '</select></label></div>' : '') +
          (st.env === 'monthly' ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' + ITEMS.map(function (o) {
            return '<label style="border:1px solid ' + (st.item === o ? '#111' : '#D9D8D5') + ';padding:6px 12px;cursor:pointer;background:' + (st.item === o ? '#F2F2F2' : '#fff') + '"><input type="radio" name="er_i" value="' + o + '"' + (st.item === o ? ' checked' : '') + ' style="margin-right:6px">' + o + '</label>';
          }).join('') + '</div>' : '') +
          (st.env === 'hoebi' ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' + ORGS.map(function (o) {
            return '<label style="border:1px solid ' + (st.org === o ? '#111' : '#D9D8D5') + ';padding:6px 12px;cursor:pointer;background:' + (st.org === o ? '#F2F2F2' : '#fff') + '"><input type="radio" name="er_o" value="' + o + '"' + (st.org === o ? ' checked' : '') + ' style="margin-right:6px">' + o + ' 회비</label>';
          }).join('') + '</div>' : '') +
          (!coupleOk(st.env) ? '' : '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' + ['single', 'couple'].map(function (k) {
            return '<label style="border:1px solid ' + (st.kind === k ? '#111' : '#D9D8D5') + ';padding:8px 14px;cursor:pointer;font-weight:700;background:' + (st.kind === k ? '#111;color:#fff' : '#fff') + '"><input type="radio" name="er_k" value="' + k + '"' + (st.kind === k ? ' checked' : '') + ' style="display:none">' + KIND[k] + '<small style="font-weight:400;margin-left:6px">' + (k === 'single' ? '내 이름만' : '나 + 배우자 이름') + '</small></label>';
          }).join('') + '</div>') +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">' +
          '<label style="font-size:.8rem">이름<input id="er_n1" value="' + esc(st.n1) + '" maxlength="8" placeholder="본인 이름" style="width:100%"></label>' +
          (st.kind === 'couple' && coupleOk(st.env) ? '<label style="font-size:.8rem">배우자 이름<input id="er_n2" value="' + esc(st.n2) + '" maxlength="8" placeholder="배우자 이름" style="width:100%"></label>' : '') +
          '<label style="font-size:.8rem">장수<select id="er_q" style="width:100%">' + qtys(st.env).map(function (n) { return '<option value="' + n + '"' + (n === st.qty ? ' selected' : '') + '>' + n + '장</option>'; }).join('') + '</select></label>' +
          (st.env === 'baptism' ? '<label style="font-size:.8rem">직분(선택)<input id="er_j" value="' + esc(st.jik) + '" maxlength="6" placeholder="예: 집사" style="width:100%"></label>' : '') +
          (st.env === 'ilcheon' ? '<label style="font-size:.8rem;grid-column:1/-1">기도제목(선택 · 한 줄에 하나씩)<textarea id="er_t" rows="3" maxlength="120" style="width:100%;font:inherit">' + esc(st.t) + '</textarea></label>' +
            '<label style="font-size:.8rem;grid-column:1/-1">기간(선택)<input id="er_p" value="' + esc(st.per) + '" maxlength="30" placeholder="예: 2027년 1월 ~ 2029년 12월" style="width:100%"></label>' +
            '<label style="font-size:.8rem;grid-column:1/-1">말씀(선택)<textarea id="er_v" rows="2" maxlength="120" style="width:100%;font:inherit">' + esc(st.v) + '</textarea></label>' : '') +
          '<label style="font-size:.8rem;grid-column:1/-1">남길 말(선택)<input id="er_m" value="' + esc(st.memo) + '" maxlength="300" placeholder="예: 다음 달에 꼭 받고 싶어요" style="width:100%"></label></div>' +
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn btn-solid" data-act="send" style="padding:7px 16px">신청하기</button>' +
          (last ? '<button type="button" class="btn btn-line" data-act="again" style="padding:7px 12px">지난번과 같게 (' + esc(what(last) + ' · ' + last.name1 + (last.name2 ? ' · ' + last.name2 : '') + ' · ' + last.qty + '장') + ')</button>' : '') +
          '<span id="er_msg" style="font-size:.86rem"></span></div></div>' : '') +
        (note ? '<p style="color:#2E7D32;margin:8px 0 0">' + esc(note) + '</p>' : '') +
        (st.mine.length ? '<div style="margin-top:10px"><div style="font-size:.8rem;color:#898885;margin:4px 0">내 신청</div>' + st.mine.map(function (r) {
          var s = ST[r.status] || [r.status, '#555'];
          return '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:baseline;padding:5px 0;border-top:1px solid #F2F1EE;font-size:.86rem"><b style="color:' + s[1] + ';min-width:70px">' + s[0] + '</b>' +
            '<span>' + esc(String(r.created_at).slice(0, 10)) + ' · ' + esc(what(r)) + ' · ' + esc(r.name1 + (r.name2 ? ' · ' + r.name2 : '')) + ' · ' + r.qty + '장</span>' +
            (r.status === 'open' ? '<small style="color:#898885">' + esc(batchText(r.batch)) + '</small>' : '') +
            (r.reply ? '<span style="color:#565552">— 재정부: ' + esc(r.reply) + '</span>' : '') + '</div>';
        }).join('') + '</div>' : '');
      wire();
    }
    function q(s) { return el.querySelector(s); }
    function keep() { var a = q('#er_n1'), b = q('#er_n2'), c = q('#er_q'), d = q('#er_m'); if (a) st.n1 = a.value; if (b) st.n2 = b.value; if (c) st.qty = Number(c.value); if (d) st.memo = d.value; [['#er_s', 'season'], ['#er_j', 'jik'], ['#er_t', 't'], ['#er_p', 'per'], ['#er_v', 'v']].forEach(function (k) { var x = q(k[0]); if (x) st[k[1]] = x.value; }); }
    function wire() {
      var tg = el.querySelector('[data-act=tg]'); if (tg) tg.onclick = function () { st.open = !st.open; draw(); };
      Array.prototype.forEach.call(el.querySelectorAll('input[name=er_k]'), function (r) { r.onchange = function () { keep(); st.kind = r.value; draw(); }; });
      Array.prototype.forEach.call(el.querySelectorAll('input[name=er_e]'), function (r) { r.onchange = function () { keep(); st.env = r.value; st.qty = st.env === 'common' ? 30 : 1; draw(); }; });
      Array.prototype.forEach.call(el.querySelectorAll('input[name=er_i]'), function (r) { r.onchange = function () { keep(); st.item = r.value; draw(); }; });
      Array.prototype.forEach.call(el.querySelectorAll('input[name=er_o]'), function (r) { r.onchange = function () { keep(); st.org = r.value; draw(); }; });
      var ag = el.querySelector('[data-act=again]'); if (ag) ag.onclick = function () { var l = st.mine[0]; st.env = l.env || 'common'; st.org = l.org || ''; var o = l.opts || {}; if (l.env === 'season') st.season = o.item || ''; else st.item = o.item || st.item; st.jik = o.jik || ''; st.t = o.t || ''; st.per = o.per || ''; st.v = o.v || ''; st.kind = l.kind; st.n1 = l.name1; st.n2 = l.name2 || ''; st.qty = l.qty; draw(); };
      var sd = el.querySelector('[data-act=send]'); if (sd) sd.onclick = function () {
        keep();
        var m = q('#er_msg');
        if (st.env === 'hoebi' && !st.org) { m.style.color = '#C62828'; m.textContent = '어느 기관 회비 봉투인지 골라 주세요.'; return; } m.style.color = '#898885'; m.textContent = '보내는 중…'; sd.disabled = true;
        var opts = st.env === 'season' ? { item: st.season } : st.env === 'monthly' ? { item: st.item } : st.env === 'baptism' ? { jik: st.jik } : st.env === 'ilcheon' ? { t: st.t, per: st.per, v: st.v } : {};
        var two = st.kind === 'couple' && coupleOk(st.env);
        api('rpc/fin_envreq_submit3', { p_env: st.env, p_org: st.env === 'hoebi' ? st.org : null, p_kind: two ? 'couple' : 'single', p_name1: st.n1, p_name2: two ? st.n2 : null, p_qty: st.qty, p_memo: st.memo, p_opts: opts })
          .then(function (r) { st.memo = ''; st.open = !!opt.page; return mine().then(function () { draw('✓ 신청했습니다. ' + batchText(r && r.batch) + '.'); }); })
          .catch(function (e) { sd.disabled = false; m.style.color = '#C62828'; m.textContent = (e.code === 'PGRST202' || e.status === 404) ? '신청 기능을 준비하고 있습니다.' : e.message; });
      };
    }
    function mine() {
      var uid = (sess().user || {}).id; if (!uid) return Promise.resolve();
      return api('fin_env_reqs?select=id,created_at,env,org,opts,kind,name1,name2,qty,status,reply,batch&requester_uid=eq.' + uid + '&order=created_at.desc&limit=12')
        .then(function (rows) { st.mine = rows || []; if (st.mine[0] && !st.n1) st.n1 = st.mine[0].name1; }).catch(function () { st.mine = []; });
    }
    draw(); mine().then(function () { draw(); });
    return true;
  }

  // 대시보드: 「헌금」 칸(또는 헌금 누락 확인 요청 칸) 아래에 붙인다
  function dash() {
    var list = document.getElementById('offeringList');
    if (!list || !window.SUPABASE_URL || !sess()) return false;
    if (document.getElementById('erBox')) return true;
    var after = document.getElementById('omBox') || list.closest('.form-card') || list.parentElement;
    var box = document.createElement('div');
    box.id = 'erBox';
    box.style.cssText = 'margin:-10px 0 22px;padding:12px 18px;border:1px dashed #D9D8D5;border-radius:2px;background:#FDFCF9;font-size:.9rem';
    after.parentNode.insertBefore(box, after.nextSibling);
    return mount(box, {});
  }
  if (document.getElementById('offeringList') !== undefined && /dashboard/.test(location.pathname)) {
    var tries = 0;
    (function wait() { if (document.getElementById('omBox') || tries > 20) { if (dash() || ++tries > 60) return; } else tries++; setTimeout(wait, 500); })();
  }
  return { mount: mount, batchOf: batchOf, batchText: batchText };
})();
