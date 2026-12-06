/* offering-missing.js — 대시보드 「헌금」 아래 「헌금 누락 확인 요청」 (2026-12-06)
   성도가 내 헌금 내역에서 빠진 것을 알리면 재정부가 재정관리 ▸ 전표입력 ▸ 헌금누락확인요청에서 확인하고 답한다.
   DB: supabase/20261206_1900_fin_missing_reqs.sql (요청 올리기 fin_missing_submit, 내 요청만 보기)
*/
(function () {
  'use strict';
  var ITEMS = ['십일조', '감사헌금', '주일헌금', '생일감사', '선교헌금', '건축헌금', '일천번기도', '특별헌금', '차량헌금', '절기헌금', '기타'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function won(n) { return (Number(n) || 0).toLocaleString('ko-KR'); }
  function tok() { return window.WPF && window.WPF.token && window.WPF.token(); }
  function uid() { try { var t = tok(); return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (e) { return ''; } }
  function api(path, opt) {
    opt = opt || {};
    return fetch(window.SUPABASE_URL + '/rest/v1/' + path, {
      method: opt.method || 'GET',
      headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + tok(), 'Content-Type': 'application/json' },
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (r) { return r.text().then(function (t) { var j = t ? JSON.parse(t) : null; if (!r.ok) throw new Error((j && (j.message || j.hint)) || ('HTTP ' + r.status)); return j; }); });
  }
  var ST = { open: ['확인 중', '#B26A00'], done: ['처리됨', '#2E7D32'], rejected: ['해당 없음', '#898885'] };

  function mount() {
    var list = document.getElementById('offeringList');
    if (!list || !tok() || !window.SUPABASE_URL) return false;
    if (document.getElementById('omBox')) return true;
    var card = list.closest('.form-card') || list.parentElement;
    var box = document.createElement('div');
    box.id = 'omBox';
    box.style.cssText = 'margin:-10px 0 22px;padding:12px 18px;border:1px dashed #D9D8D5;border-radius:2px;background:#FDFCF9;font-size:.9rem';
    card.parentNode.insertBefore(box, card.nextSibling);
    draw(box, false);
    return true;
  }
  function draw(box, open) {
    var today = new Date(); today.setDate(today.getDate() - today.getDay());   // 이번 주 주일
    var d0 = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
    box.innerHTML = '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span>내 헌금 내역에 빠진 헌금이 있나요?</span>' +
      '<button type="button" class="btn btn-line" id="omToggle" style="padding:5px 12px;font-size:.85rem">' + (open ? '닫기' : '헌금 누락 확인 요청') + '</button></div>' +
      (open ? '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-top:10px">' +
        '<label style="font-size:.8rem">헌금한 날<input type="date" id="omDate" value="' + d0 + '" style="width:100%"></label>' +
        '<label style="font-size:.8rem">항목<input id="omAcc" list="omAccs" placeholder="예: 십일조" style="width:100%"><datalist id="omAccs">' + ITEMS.map(function (x) { return '<option value="' + x + '">'; }).join('') + '</datalist></label>' +
        '<label style="font-size:.8rem">금액(원)<input id="omAmt" inputmode="numeric" placeholder="0" style="width:100%;text-align:right"></label>' +
        '<label style="font-size:.8rem;grid-column:1/-1">메모(선택)<input id="omMemo" placeholder="예: 통장으로 보냄, 봉투에 이름을 못 씀" style="width:100%"></label></div>' +
        '<div style="display:flex;gap:8px;align-items:center;margin-top:8px"><button type="button" class="btn btn-solid" id="omSend" style="padding:6px 14px">요청 보내기</button><span id="omMsg" style="font-size:.85rem"></span></div>' : '') +
      '<div id="omMine" style="margin-top:8px"></div>';
    box.querySelector('#omToggle').onclick = function () { draw(box, !open); };
    if (open) {
      var amt = box.querySelector('#omAmt');
      amt.addEventListener('input', function () { var n = Number(amt.value.replace(/[^0-9]/g, '')); amt.value = n ? won(n) : ''; });
      box.querySelector('#omSend').onclick = function () {
        var m = box.querySelector('#omMsg'), a = Number(amt.value.replace(/[^0-9]/g, '')), dt = box.querySelector('#omDate').value;
        if (!dt || !a) { m.style.color = '#C62828'; m.textContent = '날짜와 금액을 넣어 주세요.'; return; }
        m.style.color = '#898885'; m.textContent = '보내는 중…';
        api('rpc/fin_missing_submit', { method: 'POST', body: { p_date: dt, p_account: box.querySelector('#omAcc').value.trim(), p_amount: a, p_memo: box.querySelector('#omMemo').value.trim() } })
          .then(function () { draw(box, false); var mm = box.querySelector('#omMine'); var t = document.createElement('p'); t.style.cssText = 'color:#2E7D32;margin:0 0 6px'; t.textContent = '✓ 요청을 보냈습니다. 재정부가 확인한 뒤 여기에 답이 보입니다.'; mm.parentNode.insertBefore(t, mm); })
          .catch(function (e) { m.style.color = '#C62828'; m.textContent = e.message; });
      };
    }
    mine(box.querySelector('#omMine'));
  }
  function mine(el) {
    var me = uid(); if (!me) return;
    api('fin_missing_reqs?select=id,created_at,offer_date,account,amount,memo,status,reply&requester_uid=eq.' + me + '&order=created_at.desc&limit=20').then(function (rows) {
      if (!rows || !rows.length) { el.innerHTML = ''; return; }
      el.innerHTML = '<div style="font-size:.8rem;color:#898885;margin:4px 0">내가 보낸 요청</div>' + rows.map(function (r) {
        var s = ST[r.status] || [r.status, '#555'];
        return '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:baseline;padding:5px 0;border-top:1px solid #F2F1EE;font-size:.86rem">' +
          '<b style="color:' + s[1] + ';min-width:56px">' + s[0] + '</b><span>' + esc(String(r.offer_date)) + ' · ' + esc(r.account || '항목 미정') + ' · ' + won(r.amount) + '원</span>' +
          (r.reply ? '<span style="color:#565552">— 재정부: ' + esc(r.reply) + '</span>' : '') + '</div>';
      }).join('');
    }).catch(function () { el.innerHTML = ''; });
  }
  // 헌금 칸이 그려질 때까지 기다렸다가 붙인다
  var tries = 0;
  (function wait() { if (mount() || ++tries > 60) return; setTimeout(wait, 500); })();
})();
