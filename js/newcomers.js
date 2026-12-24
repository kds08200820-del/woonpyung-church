/* newcomers.js — 새가족 등록 신청 목록(교적부 ▸ 권한 관리 맨 위, 관리자만) (2026-12-24 담임목사 지시)
 *  「처음 오셨나요」(welcome.html)의 등록 신청이 쌓인다(supabase/20261224_1900). 「연락함」을 누르면 홈의 「새 신청」 숫자에서 빠진다.
 *  WPCNewcomers.mount(칸)
 */
(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rpc(name, body) {
    return fetch(window.SUPABASE_URL + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + WPF.token(), 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.text().then(function (t) { if (!r.ok) throw new Error('HTTP ' + r.status); return t ? JSON.parse(t) : null; }); });
  }
  function day(iso) { var d = new Date(iso); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  function row(q) {
    var tel = String(q.phone).replace(/[^\d+]/g, '');
    return '<tr><td style="white-space:nowrap">' + esc(day(q.at)) + '</td><td><b>' + esc(q.name) + '</b></td><td style="white-space:nowrap"><a href="tel:' + esc(tel) + '">' + esc(q.phone) + '</a></td><td>' + esc(q.visit || '-') + '</td><td>' + esc(q.family || '-') + '</td>' +
      '<td style="white-space:pre-wrap;min-width:160px">' + esc(q.message || '-') + '</td><td style="text-align:right;white-space:nowrap">' + (q.doneAt ? '<span style="color:var(--ink-soft);font-size:.84rem">' + esc(day(q.doneAt)) + ' 연락함</span> ' : '') +
      '<button type="button" class="btn ' + (q.doneAt ? 'btn-line' : 'btn-solid') + '" data-id="' + esc(q.id) + '" data-done="' + (q.doneAt ? '0' : '1') + '" style="padding:5px 12px;font-size:.84rem">' + (q.doneAt ? '되돌리기' : '연락함') + '</button></td></tr>';
  }
  function table(list) { return '<div style="overflow:auto"><table class="fin-table"><thead><tr><th>신청일</th><th>이름</th><th>연락처</th><th>방문 예정일</th><th>함께 오는 가족</th><th>남긴 말씀</th><th></th></tr></thead><tbody>' + list.map(row).join('') + '</tbody></table></div>'; }
  function mount(box, opened) {
    if (!box) return;
    rpc('newcomer_list').then(function (list) {
      list = list || [];
      if (!list.length) { box.innerHTML = ''; return; }
      var wait = list.filter(function (q) { return !q.doneAt; }), done = list.filter(function (q) { return q.doneAt; });
      box.innerHTML = '<div class="fin-card" style="margin-bottom:14px"><h3 style="margin:0 0 6px;font-size:1rem">새가족 등록 신청 ' + wait.length + '건</h3>' +
        '<p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:12px">홈페이지 「처음 오셨나요」에서 온 신청입니다. 연락하신 뒤 「연락함」을 누르면 홈의 새 신청 숫자에서 빠집니다.</p>' +
        (wait.length ? table(wait) : '<p style="margin:0;font-size:.92rem">연락을 기다리는 신청이 없습니다.</p>') +
        (done.length ? '<details style="margin-top:12px"' + (opened ? ' open' : '') + '><summary style="cursor:pointer;font-size:.9rem">연락한 신청 ' + done.length + '건</summary>' + table(done) + '</details>' : '') +
        '<p role="alert" class="nc-err" style="margin:8px 0 0;color:#A33A2A;font-size:.88rem"></p></div>';
      Array.prototype.forEach.call(box.querySelectorAll('button[data-id]'), function (b) {
        b.onclick = function () {
          b.disabled = true;
          var dt = box.querySelector('details');
          rpc('newcomer_handle', { p_id: Number(b.dataset.id), p_done: b.dataset.done === '1' }).then(function () { mount(box, !!(dt && dt.open)); })
            .catch(function () { b.disabled = false; box.querySelector('.nc-err').textContent = '저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; });
        };
      });
    }).catch(function () { box.innerHTML = ''; });
  }
  window.WPCNewcomers = { mount: mount };
})();
