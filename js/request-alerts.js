/* request-alerts.js — 홈 첫 화면 「나의 신앙정원」 옆의 「새 신청 N」 (2026-12-24 담임목사: "모든 신청은 이곳 알람으로 오게 하세요")
 *  · 관리자 · 재정 담당 · 선교 임원 · 식탁교제 담당에게만, 자기가 처리할 신청이 있을 때만 보인다.
 *  · 건수는 서버의 request_alerts() 가 권한에 맞춰 센다(supabase/20261224_1800). 이름이나 내용은 받지 않는다.
 *  · 누르면 종류별 건수가 나오고, 고르면 처리하는 화면으로 간다. 새 종류를 더하려면 SQL 과 아래 KINDS 두 곳에 넣는다.
 */
(function () {
  'use strict';
  var KINDS = {
    tax: ['기부금영수증 신청', 'finance.html?tab=receipt', '발급하면 숫자가 빠집니다'],
    env: ['헌금봉투 신청', 'finance.html?tab=r:envreq', '인쇄함으로 바꾸면 빠집니다'],
    form: ['신청서 신청', 'affairs.html?tab=forms', '열어 보면 빠집니다'],
    newcomer: ['새가족 등록 신청', 'gyojeok.html#perm', '연락함을 누르면 빠집니다'],
    match: ['교적 인증 신청', 'gyojeok.html#perm', '승인하거나 돌려보내면 빠집니다'],
    missing: ['헌금누락확인요청', 'finance.html?tab=missing', '답하면 빠집니다'],
    petition: ['부서 청원', 'finance.html?tab=wk_pet', '승인하거나 돌려보내면 빠집니다'],
    report: ['기관 보고서', 'org-report.html', '승인하거나 돌려보내면 빠집니다'],
    mission: ['구제선교위원회 정회원 가입', 'mission.html#join', '확인하면 빠집니다'],
    meal: ['식탁교제 봉사 신청', 'dashboard.html#meal-manage', '열어 보면 빠집니다'],
    market: ['달란트 마켓', 'talent-market.html#manage', '준비했다고 누르거나 확인하면 빠집니다']
  };
  var bell = document.getElementById('hpAlert'), rows = [], box = null, last = 0;
  if (!bell || !window.SUPABASE_URL) return;
  function token() {
    try {
      var s = JSON.parse(localStorage.getItem('sb-' + new URL(window.SUPABASE_URL).hostname.split('.')[0] + '-auth-token') || 'null');
      s = s && s.currentSession ? s.currentSession : s; return (s && s.access_token) || '';
    } catch (e) { return ''; }
  }
  function rpc(name, body) {
    return fetch(window.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + name, {
      method: 'POST', keepalive: true, headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(function (t) { return t ? JSON.parse(t) : null; });
  }
  function draw() {
    var sum = rows.reduce(function (a, r) { return a + r.n; }, 0);
    bell.hidden = !sum;
    bell.innerHTML = sum ? '새 신청 <b>' + (sum > 99 ? '99+' : sum) + '</b>' : '';
    bell.setAttribute('aria-label', '새 신청 ' + sum + '건 보기');
    if (!sum) close();
  }
  function load() {
    if (!token()) { rows = []; draw(); return; }
    last = Date.now();
    rpc('request_alerts').then(function (r) { rows = (Array.isArray(r) ? r : []).filter(function (x) { return KINDS[x.k] && x.n > 0; }); draw(); }).catch(function () { /* 다음에 다시 */ });
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function close() { if (!box) return; box.remove(); box = null; document.removeEventListener('keydown', onKey); if (!bell.hidden) bell.focus(); }
  function open() {
    close();
    box = document.createElement('div'); box.className = 'ra-back';
    box.innerHTML = '<div class="ra-box" role="dialog" aria-modal="true" aria-label="새 신청"><div class="ra-head"><b>새 신청</b><button type="button" class="ra-x">닫기</button></div>' +
      rows.map(function (r) { var k = KINDS[r.k]; return '<a class="ra-row" data-k="' + r.k + '" href="' + k[1] + '"><span>' + k[0] + '<small>' + k[2] + '</small></span><b>' + r.n + '건</b></a>'; }).join('') + '</div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) {
      if (e.target === box || e.target.closest('.ra-x')) { close(); return; }
      var a = e.target.closest('.ra-row');
      if (a && (a.dataset.k === 'form' || a.dataset.k === 'meal')) rpc('request_alert_seen', { p_kind: a.dataset.k }).catch(function () { });
    });
    document.addEventListener('keydown', onKey);
    box.querySelector('.ra-row').focus();
  }
  // 정원 칸 전체가 정원으로 가는 고리라, 이 단추는 그 앞에서 받아 멈춘다
  bell.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); open(); });
  bell.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(); } });
  load();
  document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - last > 15000) load(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) load(); });
  setInterval(function () { if (!document.hidden) load(); }, 120000);
})();
