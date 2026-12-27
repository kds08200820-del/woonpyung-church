/* tax-request.js — 대시보드 「헌금」 칸의 기부금영수증 신청 (2026-12-24 담임목사 지시)
 *  · 나 / 가족 합산(배우자 · 자녀 · 부모 가운데 고른 사람, 2026-12-26)과 귀속연도를 골라 신청한다. 내 정보의 기부금영수증 신청과 같은 tax_requests 에 쌓이고,
 *    관리자는 내 정보 · 회원 관리의 「기부금영수증 신청」, 재정은 장부관리 ▸ 기부금영수증에서 본다. (supabase/20261224_1300 · 1400 · 1600, 20261226_2000)
 *  · 주민번호는 뒤 첫자리 하나만 받는다. 알림 메일에는 이름 · 연락처를 넣지 않는다.
 *  · dashboard.html#tax 로 들어오면(홈 「나의 신앙정원」의 바로가기) 신청서를 펴고 이 칸으로 내려온다. 이미 신청했으면 신청 내역을 보인다.
 *  WPCTax.mount(칸, me)   me = {memberName, spouse}
 */
(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uidOf(tok) { try { return JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || ''; } catch (e) { return ''; } }
  function api(m, path, body) {
    return fetch(window.SUPABASE_URL + '/rest/v1/' + path, {
      method: m, headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + WPF.token(), 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.text().then(function (t) { if (!r.ok) throw new Error(t || 'HTTP ' + r.status); return t ? JSON.parse(t) : null; }); });
  }
  function notify() {   /* 접수 알림 — 누구인지는 적지 않는다 */
    if (!window.FORMSUBMIT_EMAIL) return;
    fetch('https://formsubmit.co/ajax/' + encodeURIComponent(window.FORMSUBMIT_EMAIL), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ _subject: '[운평장로교회] 새 기부금영수증 신청 접수', _template: 'table', _captcha: 'false', 안내: "홈페이지 재정관리 ▸ 장부관리 ▸ 기부금영수증에서 확인해 주세요." })
    }).catch(function () { });
  }
  function mount(el, me) {
    var uid = window.WPF && WPF.token && WPF.token() ? uidOf(WPF.token()) : '';
    if (!el || !uid || !window.SUPABASE_URL) return;
    var now = new Date(), Y = now.getFullYear(), def = now.getMonth() < 6 ? Y - 1 : Y, mine = [], prof = {}, fam = [], open = false, note = '';
    var F = 'display:block;width:100%;margin-top:4px;padding:9px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;font-size:.92rem;background:#fff;box-sizing:border-box;', L = 'display:block;font-size:.84rem;';
    function famText(a) { var t = a.map(function (m) { return m.name; }).join(' · '); return t.length <= 40 ? t : a[0].name + ' 외 ' + (a.length - 1) + '명'; }
    function scopeName(r) { return r.scope === 'family' ? '가족 합산' + (r.spouse_name ? ' (' + r.name + ' · ' + r.spouse_name + ')' : '') : r.scope === 'self' ? '나 (' + r.name + ')' : r.name; }
    function load() {
      return Promise.all([api('GET', 'tax_requests?user_id=eq.' + uid + '&select=*&order=created_at.desc'), api('GET', 'profiles?id=eq.' + uid + '&select=name,phone,birth,address').catch(function () { return []; }), api('POST', 'rpc/my_tax_family', {}).catch(function () { return []; })])
        .then(function (r) { mine = r[0] || []; prof = (r[1] || [])[0] || {}; fam = Array.isArray(r[2]) ? r[2] : []; });
    }
    function draw() {
      var name = me.memberName || prof.name || '';
      el.innerHTML = '<div style="border:1px solid #E1E0DD;border-radius:2px;padding:12px 14px;margin-bottom:14px">' +
        '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><div style="flex:1;min-width:170px"><b style="font-size:.94rem">기부금영수증</b><div style="font-size:.82rem;color:#6F6E6B">연말정산에 쓰는 영수증을 교회에 신청합니다</div></div>' +
        '<button type="button" class="btn ' + (open ? 'btn-line' : 'btn-solid') + ' tx-open" aria-expanded="' + open + '" style="padding:8px 16px;font-size:.88rem">' + (open ? '닫기' : '기부금영수증 신청하기') + '</button></div>' +
        mine.map(function (r) {
          var d = new Date(r.created_at);
          return '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px solid #F4F3F0;margin-top:10px;padding-top:10px;font-size:.88rem"><span style="flex:1;min-width:170px">' + (r.fy ? r.fy + '년 · ' : '') + esc(scopeName(r)) +
            '<span style="color:#6F6E6B"> · ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 신청함</span></span><button type="button" class="btn btn-line" data-cancel="' + r.id + '" style="padding:4px 10px;font-size:.8rem">신청 취소</button></div>';
        }).join('') + '<p class="tx-note" role="status" style="margin:' + (note ? '10px' : '0') + ' 0 0;font-size:.86rem">' + esc(note) + '</p>' +
        (open ? '<form class="tx-form" style="border-top:1px solid #F4F3F0;margin-top:12px;padding-top:12px">' +
          '<fieldset style="border:0;padding:0;margin:0 0 12px"><legend style="font-size:.84rem;padding:0;margin-bottom:4px">누구의 헌금으로 받을까요</legend>' +
            '<label style="display:block;padding:6px 0;font-size:.94rem"><input type="radio" name="scope" value="self"' + (fam.length ? '' : ' checked') + '> 나' + (name ? ' (' + esc(name) + ')' : '') + '</label>' +
            (fam.length ? '<label style="display:block;padding:6px 0;font-size:.94rem"><input type="radio" name="scope" value="family"> 가족 합산</label>' +
              '<div class="tx-fam" hidden style="padding:2px 0 6px 24px"><div style="font-size:.82rem;color:#6F6E6B">나와 함께 합칠 가족을 골라 주세요.</div>' +
                fam.map(function (m, i) { return '<label style="display:inline-block;padding:6px 16px 6px 0;font-size:.92rem"><input type="checkbox" name="fam" value="' + i + '"> ' + esc(m.name) + ' <span style="color:#6F6E6B">' + esc(m.rel) + '</span></label>'; }).join('') + '</div>'
              : '<div style="font-size:.82rem;color:#6F6E6B">교적에 배우자 · 자녀 · 부모가 같은 세대로 되어 있으면 가족 합산도 고를 수 있습니다.</div>') + '</fieldset>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">' +
          '<label style="' + L + '">어느 해 헌금<select name="fy" style="' + F + '">' + [Y, Y - 1].map(function (y) { return '<option value="' + y + '"' + (y === def ? ' selected' : '') + '>' + y + '년</option>'; }).join('') + '</select></label>' +
          '<label style="' + L + '">받는 분 이름<input name="name" maxlength="40" value="' + esc(name) + '" style="' + F + '"></label>' +
          '<label style="' + L + '">전화번호<input name="phone" type="tel" maxlength="20" placeholder="010-0000-0000" value="' + esc(prof.phone) + '" style="' + F + '"></label>' +
          '<label style="' + L + '">생년월일<input name="birth" maxlength="10" placeholder="1981-08-19" value="' + esc(prof.birth) + '" style="' + F + '"></label>' +
          '<label style="' + L + '">주민번호 뒤 첫자리 (숫자 하나)<span style="display:flex;align-items:center;gap:8px;margin-top:4px"><input name="rrn" maxlength="1" inputmode="numeric" autocomplete="off" placeholder="0" style="' + F + 'width:46px;margin-top:0;text-align:center"><span aria-hidden="true" style="font-size:1.1rem;letter-spacing:.28em;line-height:1;padding-top:.3em">******</span></span></label>' +
          '<label style="' + L + 'grid-column:1/-1">주소<input name="address" maxlength="200" value="' + esc(prof.address) + '" style="' + F + '"></label></div>' +
          '<p style="font-size:.8rem;color:#6F6E6B;margin:10px 0">적으신 내용은 영수증 발급에만 쓰며 본인과 관리자 · 재정 담당자만 볼 수 있습니다.</p>' +
          '<button type="submit" class="btn btn-solid tx-send" style="padding:8px 18px;font-size:.88rem">신청하기</button> <span class="tx-err" role="alert" style="font-size:.86rem;color:#A33A2A"></span></form>' : '') + '</div>';
      el.querySelector('.tx-open').onclick = function () { open = !open; note = ''; draw(); };
      Array.prototype.forEach.call(el.querySelectorAll('[data-cancel]'), function (b) {
        b.onclick = function () {
          if (!confirm('이 기부금영수증 신청을 취소할까요?')) return;
          b.disabled = true;
          api('DELETE', 'tax_requests?id=eq.' + b.dataset.cancel + '&user_id=eq.' + uid).then(load).then(function () { note = '신청을 취소했습니다.'; draw(); }).catch(function () { note = '취소하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; draw(); });
        };
      });
      var f = el.querySelector('.tx-form'); if (!f) return;
      Array.prototype.forEach.call(f.querySelectorAll('[name=scope]'), function (r) { r.onchange = function () { var b = f.querySelector('.tx-fam'); if (b) b.hidden = r.value !== 'family'; }; });
      f.elements.rrn.oninput = function () { this.value = this.value.replace(/\D/g, ''); };
      f.onsubmit = function (e) {
        e.preventDefault();
        var err = el.querySelector('.tx-err'), v = function (n) { return f.elements[n].value.trim(); }, s = f.querySelector('[name=scope]:checked'), fy = Number(v('fy'));
        function no(t, n) { err.textContent = t; if (n) f.elements[n].focus(); }
        if (!s) return no('나 또는 가족 합산을 골라 주세요.');
        var pick = s.value === 'family' ? Array.prototype.map.call(f.querySelectorAll('[name=fam]:checked'), function (c) { return fam[Number(c.value)]; }) : [];
        if (s.value === 'family' && !pick.length) return no('함께 합칠 가족을 한 사람 이상 골라 주세요. 혼자이면 「나」를 골라 주세요.');
        if (mine.some(function (r) { return r.fy === fy; })) return no(fy + '년은 이미 신청하셨습니다. 바꾸시려면 위에서 취소한 뒤 다시 신청해 주세요.');
        if (!v('name')) return no('이름을 적어 주세요.', 'name');
        if (!v('phone')) return no('전화번호를 적어 주세요.', 'phone');
        if (!/^\d{4}[-. ]?\d{1,2}[-. ]?\d{1,2}$/.test(v('birth'))) return no('생년월일을 1981-08-19 처럼 적어 주세요.', 'birth');
        if (!/^\d$/.test(v('rrn'))) return no('주민번호 뒤 첫자리 숫자 하나를 적어 주세요.', 'rrn');
        if (!v('address')) return no('주소를 적어 주세요.', 'address');
        var btn = el.querySelector('.tx-send'); btn.disabled = true; err.textContent = '';
        api('POST', 'tax_requests', { user_id: uid, name: v('name'), phone: v('phone'), birth: v('birth'), rrn_front: v('rrn') + '******', address: v('address'), fy: fy, scope: s.value, spouse_name: pick.length ? famText(pick) : null, family_keys: pick.length ? pick.map(function (m) { return m.key; }) : null })
          .then(function () { notify(); open = false; note = '신청했습니다. 교회에서 확인한 뒤 발급해 드립니다.'; return load().catch(function () { }); }).then(function () {
            draw();   /* 신청서가 접히면 화면이 위로 줄어 「신청했습니다」가 안 보인다 — 이 칸으로 올린다 */
            var y = el.getBoundingClientRect().top - 90; if (y < 0) scrollBy(0, y);
          })
          .catch(function (x) { btn.disabled = false; no(/23505|duplicate/.test(x.message) ? fy + '년은 이미 신청하셨습니다.' : '신청하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'); });
      };
    }
    /* 위 칸들이 늦게 채워지며 자리가 밀리므로, 손대기 전까지 몇 초 동안 이 칸을 따라간다 */
    function follow() {
      var on = true, ro, ev = ['touchstart', 'wheel', 'keydown', 'mousedown'];
      function stop() { if (!on) return; on = false; if (ro) ro.disconnect(); ev.forEach(function (k) { removeEventListener(k, stop, true); }); }
      function go() { if (on) scrollTo(0, Math.max(0, el.getBoundingClientRect().top + scrollY - 90)); }
      ev.forEach(function (k) { addEventListener(k, stop, { capture: true, passive: true }); });
      if (window.ResizeObserver) { ro = new ResizeObserver(go); ro.observe(document.body); }
      go(); setTimeout(stop, 8000);
    }
    load().then(function () {
      var jump = location.hash === '#tax';
      if (jump) open = !mine.some(function (r) { return r.fy === def; });
      draw();
      if (jump) follow();
    }).catch(function () { el.innerHTML = ''; });
  }
  window.WPCTax = { mount: mount };
})();
