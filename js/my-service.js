/* my-service.js — 대시보드 「나의 봉사」 (2026-12-24 담임목사 지시)
 *  · 연간 봉사 일정 · 한 주 전 알림 · 봉사 교체 요청과 수락: rpc my_worship_duties · worship_choices · worship_exchange (supabase/20261224_0800)
 *  · 주일 식탁교제 봉사 신청: rpc fellowship_board · fellowship_apply (supabase/20261224_0830)
 *  · 명단은 설정 → 연간 봉사위원 하나. 수락되면 서버가 그 명단을 고치고 주보가 그대로 따른다.
 *  · 함수가 없으면(SQL 실행 전) 조용히 숨긴다.
 */
(function () {
  'use strict';
  var KIND = { offering: '헌금위원', guide: '안내위원', parking: '주차·사찰', prayer: '대표기도' };
  var STATE = { pending: '답을 기다리는 중', accept: '교체됨', decline: '거절됨', cancel: '취소함', expired: '기한 지남', invalid: '명단이 바뀌어 무효' };
  var LINE = 'padding:10px 0;border-top:1px solid #F4F3F0;', SUB = 'font-size:.82rem;color:#6F6E6B;', BTN = 'padding:6px 12px;font-size:.84rem;min-height:36px;';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function at(d) { return new Date(d + 'T00:00:00'); }
  function md(d) { return Number(d.slice(5, 7)) + '월 ' + Number(d.slice(8, 10)) + '일'; }
  function monthly(k) { return k === 'offering' || k === 'guide'; }
  function sundays(d) {
    var out = [], y = +d.slice(0, 4), m = +d.slice(5, 7);
    for (var i = 1; i <= new Date(y, m, 0).getDate(); i++) if (new Date(y, m - 1, i).getDay() === 0) out.push(i);
    return out;
  }
  function when(k, d) { return monthly(k) ? Number(d.slice(5, 7)) + '월 한 달' : md(d); }
  function days(a, b) { return Math.round((at(b) - at(a)) / 864e5); }
  function errText(e) { var m = String((e && e.message) || e); try { m = JSON.parse(m).message || m; } catch (x) { } return m; }

  function load(el, rpcFetch) {
    if (!el) return;
    function rpc(name, body) { return rpcFetch('rpc/' + name, { method: 'POST', body: JSON.stringify(body || {}) }); }
    var duty = null, meal = null, year = '', picks = {}, openDay = '';
    function refresh() {
      return Promise.all([
        rpc('my_worship_duties').catch(function () { return null; }),
        rpc('fellowship_board').catch(function () { return null; })
      ]).then(function (r) {
        duty = r[0] && r[0].linked ? r[0] : null;
        meal = r[1] && (r[1].linked || r[1].admin) ? r[1] : null;
        draw();
      });
    }
    function act(btn, run, done) {
      if (btn) btn.disabled = true;
      return run().then(function (v) { return refresh().then(function () { say(typeof done === 'function' ? done(v) : done); }); })
        .catch(function (e) { if (btn) btn.disabled = false; say(errText(e), true); });
    }
    function say(t, bad) { var m = el.querySelector('#svMsg'); if (m) { m.textContent = t || ''; m.style.color = bad ? '#A33A2A' : '#2B2A28'; if (t) m.scrollIntoView({ block: 'nearest' }); } }

    /* ── 봉사 일정과 교체 ── */
    function noticeHTML() {
      if (!duty.items.length) return '';
      return '<div style="background:#FBFAF8;border:1px solid #EFEDEA;border-radius:3px;padding:10px 14px;margin-bottom:10px">' + duty.items.map(function (x) {
        var n = days(duty.today, x.date);
        return '<div style="line-height:1.8"><b>' + md(x.date) + ' 주일 · ' + esc(KIND[x.kind]) + '</b> <span style="' + SUB + '">' + (n ? n + '일 남음' : '오늘') + '</span></div>';
      }).join('') + '</div>';
    }
    function reqHTML(r) {
      var get = r.sent ? r.who : r.other_name, open = r.state === 'pending';
      var line = r.sent ? esc(r.other_name) + '님께 보낸 요청' : esc(r.who) + '님이 보낸 요청';
      var mine = r.sent ? r.a : r.b, theirs = r.sent ? r.b : r.a;
      return '<div style="' + LINE + '"><b>' + line + '</b> <span style="' + SUB + '">' + esc(STATE[r.state] || r.state) + '</span>' +
        '<div style="font-size:.9rem;line-height:1.7">' + esc(KIND[r.kind]) + ' · ' + esc(get) + ' ' + when(r.kind, mine) + ' ↔ ' + esc(r.sent ? r.other_name : r.who) + ' ' + when(r.kind, theirs) + '</div>' +
        '<div style="' + SUB + '">사유: ' + esc(r.reason) + (open ? ' · ' + md(r.deadline) + '까지 답해야 합니다' : '') + '</div>' +
        (open ? '<div style="display:flex;gap:8px;margin-top:8px">' + (r.sent
          ? '<button type="button" class="btn btn-line" data-ex="cancel" data-id="' + esc(r.id) + '" style="' + BTN + '">요청 취소</button>'
          : '<button type="button" class="btn btn-solid" data-ex="accept" data-id="' + esc(r.id) + '" style="' + BTN + '">수락</button><button type="button" class="btn btn-line" data-ex="decline" data-id="' + esc(r.id) + '" style="' + BTN + '">거절</button>') + '</div>' : '') + '</div>';
    }
    function dutyHTML() {
      var t = duty.today, open = duty.requests.filter(function (r) { return r.state === 'pending'; }), old = duty.requests.filter(function (r) { return r.state !== 'pending'; });
      open.sort(function (a, b) { return a.sent - b.sent; });
      var html = noticeHTML();
      if (open.length) html += '<h4 style="margin:12px 0 6px;font-size:.94rem">봉사 교체 요청</h4>' + open.map(reqHTML).join('');
      var years = duty.annual.map(function (x) { return x.date.slice(0, 4); }).filter(function (y, i, a) { return a.indexOf(y) === i; });
      if (years.length) {
        if (years.indexOf(year) < 0) {
          var next = duty.annual.filter(function (x) { return x.deadline >= t; })[0] || duty.annual.filter(function (x) { return (monthly(x.kind) ? x.date.slice(0, 7) >= t.slice(0, 7) : x.date >= t); })[0];
          year = next ? next.date.slice(0, 4) : years[years.length - 1];
        }
        html += '<div style="display:flex;align-items:center;gap:8px;margin:14px 0 6px"><h4 style="margin:0;font-size:.94rem;flex:1">연간 봉사 일정</h4>' + years.map(function (y) {
          return '<button type="button" class="btn ' + (y === year ? 'btn-solid' : 'btn-line') + '" data-year="' + y + '" aria-pressed="' + (y === year) + '" style="' + BTN + '">' + y + '년</button>';
        }).join('') + '</div>';
        html += duty.annual.filter(function (x) { return x.date.slice(0, 4) === year; }).map(function (x) {
          var past = monthly(x.kind) ? x.date.slice(0, 7) < t.slice(0, 7) : x.date < t;
          var busy = open.some(function (r) { return r.kind === x.kind && (r.sent ? r.a : r.b) === x.date; });
          var soon = x.kind !== 'parking' || days(t, x.date) <= 14, can = !past && !busy && x.deadline >= t && soon;
          var note = past ? '지난 봉사' : busy ? '교체 요청 중' : x.deadline < t ? '교체 마감됨' : !soon ? '교체는 2주 전부터' : '교체는 ' + md(x.deadline) + '까지';
          return '<div style="' + LINE + (past ? 'opacity:.55;' : '') + '"><div style="display:flex;align-items:center;gap:10px"><div style="flex:1;min-width:0"><b>' + when(x.kind, x.date) + '</b> ' + esc(KIND[x.kind]) +
            '<div style="' + SUB + '">' + (monthly(x.kind) ? sundays(x.date).join('·') + '일 주일 · ' : '') + note + '</div></div>' +
            (can ? '<button type="button" class="btn btn-line" data-swap="' + x.kind + '|' + x.date + '" style="' + BTN + 'flex:none">교체 요청</button>' : '') + '</div><div class="sv-form"></div></div>';
        }).join('');
      } else if (!open.length) html += '<p style="' + SUB + 'margin:4px 0">아직 맡으신 예배 봉사가 없습니다.</p>';
      if (old.length) html += '<details style="' + LINE + '"><summary style="cursor:pointer;font-size:.88rem;color:#5B5A57">지난 교체 요청 ' + old.length + '건</summary>' + old.map(reqHTML).join('') + '</details>';
      return html;
    }
    function swapForm(btn) {
      var p = btn.dataset.swap.split('|'), box = btn.closest('div[style]').parentNode.querySelector('.sv-form');
      if (box.innerHTML) { box.innerHTML = ''; return; }
      box.innerHTML = '<p style="' + SUB + '">바꿀 수 있는 분을 찾는 중…</p>';
      rpc('worship_choices', { p_kind: p[0], p_date: p[1] }).then(function (list) {
        if (!list || !list.length) { box.innerHTML = '<p style="' + SUB + '">지금 바꿀 수 있는 분이 없습니다. 교회로 말씀해 주세요.</p>'; return; }
        box.innerHTML = '<div style="background:#FBFAF8;border:1px solid #EFEDEA;border-radius:3px;padding:12px 14px;margin-top:8px">' +
          '<label style="display:block;font-size:.86rem;margin-bottom:10px">누구와 바꿀까요<select class="sv-who" style="display:block;width:100%;margin-top:4px;padding:9px;font:inherit;font-size:.95rem">' +
          list.map(function (x, i) { return '<option value="' + i + '">' + esc(x.name) + ' · ' + when(p[0], x.date) + '</option>'; }).join('') + '</select></label>' +
          '<label style="display:block;font-size:.86rem">사유<textarea class="sv-why" rows="2" maxlength="300" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px;font:inherit;font-size:.95rem"></textarea></label>' +
          '<p style="' + SUB + 'margin:8px 0">' + (monthly(p[0]) ? '한 달 전체를 서로 바꿉니다. ' : '') + '상대방이 수락하면 명단과 주보에 반영됩니다. 사유는 상대방에게만 보입니다.</p>' +
          '<button type="button" class="btn btn-solid sv-send" style="' + BTN + '">요청 보내기</button> <span class="sv-err" style="font-size:.84rem;color:#A33A2A"></span></div>';
        box.querySelector('.sv-send').onclick = function () {
          var x = list[+box.querySelector('.sv-who').value], why = box.querySelector('.sv-why').value.trim();
          if (!why) { box.querySelector('.sv-err').textContent = '사유를 적어 주세요'; box.querySelector('.sv-why').focus(); return; }
          act(this, function () { return rpc('worship_exchange', { p_action: 'send', p_input: { kind: p[0], date: p[1], targetDate: x.date, slot: x.slot, name: x.name, reason: why } }); }, x.name + '님께 요청을 보냈습니다');
        };
      }).catch(function (e) { box.innerHTML = '<p style="font-size:.84rem;color:#A33A2A">' + esc(errText(e)) + '</p>'; });
    }

    /* ── 주일 식탁교제 ── */
    function mealHTML() {
      var html = '<div style="border-top:1px solid #E3E2DF;margin-top:16px;padding-top:14px"><h4 style="margin:0 0 6px;font-size:.94rem">주일 식탁교제 봉사 신청</h4>';
      if (!meal.days.length) html += '<p style="' + SUB + 'margin:4px 0">예정된 식탁교제 날이 아직 없습니다.</p>';
      if (!openDay && meal.days.length) openDay = meal.days[0].day;
      html += meal.days.map(function (d) {
        var on = d.day === openDay, people = d.signups.map(function (s) { return s.name; }).filter(function (n, i, a) { return a.indexOf(n) === i; }).length;
        return '<details class="sv-day" data-day="' + d.day + '"' + (on ? ' open' : '') + ' style="' + LINE + '"><summary style="cursor:pointer"><b>' + md(d.day) + ' 주일</b> <span style="' + SUB + '">' +
          (d.note ? esc(d.note) + ' · ' : '') + (d.signups.length ? people + '분이 ' + d.signups.length + '가지 신청' : '아직 신청 없음') + '</span></summary>' + dayHTML(d) + '</details>';
      }).join('');
      if (meal.admin) html += '<details style="' + LINE + '"><summary style="cursor:pointer;font-size:.88rem;color:#5B5A57">관리자 · 식탁교제 날 정하기</summary>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:8px"><label style="font-size:.84rem">날짜(주일)<input type="date" id="svDay" min="' + meal.today + '" style="display:block;padding:7px;font:inherit"></label>' +
        '<label style="font-size:.84rem;flex:1;min-width:140px">안내(선택)<input type="text" id="svNote" maxlength="100" placeholder="예: 60인분" style="display:block;width:100%;box-sizing:border-box;padding:7px;font:inherit"></label>' +
        '<button type="button" class="btn btn-solid" id="svDayAdd" style="' + BTN + '">날짜 넣기</button></div>' +
        meal.days.map(function (d) { return '<div style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:.88rem"><span style="flex:1">' + md(d.day) + (d.note ? ' · ' + esc(d.note) : '') + '</span><button type="button" class="btn btn-line" data-close="' + d.day + '" style="' + BTN + '">날짜 내리기</button></div>'; }).join('') + '</details>';
      return html + '</div>';
    }
    function dayHTML(d) {
      var html = '', groups = [], mineNow = d.signups.filter(function (s) { return s.mine; }).map(function (s) { return s.dish; }), sel = picks[d.day] || (picks[d.day] = []);
      if (d.signups.length) {
        d.signups.forEach(function (s) { var g = groups.filter(function (x) { return x.c === s.category; })[0]; if (!g) groups.push(g = { c: s.category, r: [] }); g.r.push(s); });
        html += '<div style="background:#FBFAF8;border:1px solid #EFEDEA;border-radius:3px;padding:10px 14px;margin-top:10px"><div style="font-size:.86rem;font-weight:700;margin-bottom:4px">지금까지 신청한 메뉴</div>' + groups.map(function (g) {
          return '<div style="margin-top:6px"><span style="' + SUB + '">' + esc(g.c) + '</span>' + g.r.map(function (s) {
            return '<div style="display:flex;align-items:center;gap:8px;min-height:32px;font-size:.92rem"><span style="flex:1;min-width:0"><b>' + esc(s.dish) + '</b> · ' + esc(s.name) + (s.memo ? ' <span style="' + SUB + '">' + esc(s.memo) + '</span>' : '') + '</span>' +
              (s.mine || meal.admin ? '<button type="button" class="btn btn-line" data-cancel="' + esc(s.id) + '" aria-label="' + esc(s.dish) + ' 신청 취소" style="' + BTN + 'padding:3px 10px;min-height:30px">취소</button>' : '') + '</div>';
          }).join('') + '</div>';
        }).join('') + '</div>';
      }
      if (!meal.linked) return html;
      var taken = {}; d.signups.forEach(function (s) { taken[s.dish] = (taken[s.dish] || 0) + 1; });
      function chip(x, extra) {
        var mine = mineNow.indexOf(x.dish) >= 0, on = sel.some(function (p) { return p.dish === x.dish; });
        return '<button type="button" data-pick="' + esc(x.dish) + '" data-cat="' + esc(x.category) + '" aria-pressed="' + on + '"' + (mine ? ' disabled' : '') + ' style="margin:0 6px 6px 0;padding:7px 12px;min-height:36px;border-radius:3px;font:inherit;font-size:.88rem;cursor:pointer;border:1px solid ' + (on ? '#111111' : '#D9D8D5') + ';background:' + (on ? '#111111' : '#fff') + ';color:' + (on ? '#fff' : mine ? '#A7A6A3' : '#2B2A28') + '">' +
          esc(x.dish) + (mine ? ' (신청함)' : extra || (taken[x.dish] ? ' (' + taken[x.dish] + '분 신청)' : '')) + '</button>';
      }
      if (meal.mine.length) html += '<div style="margin-top:12px"><div style="font-size:.86rem;font-weight:700;margin-bottom:6px">내가 했던 반찬</div>' + meal.mine.slice(0, 12).map(function (x) { return chip(x); }).join('') + '</div>';
      var cats = []; meal.dishes.forEach(function (x) { if (cats.indexOf(x.category) < 0) cats.push(x.category); });
      html += '<div style="margin-top:12px"><div style="font-size:.86rem;font-weight:700;margin-bottom:6px">반찬 고르기</div>' + cats.map(function (c) {
        return '<div style="' + SUB + 'margin:4px 0">' + esc(c) + '</div><div>' + meal.dishes.filter(function (x) { return x.category === c; }).map(function (x) { return chip({ dish: x.name, category: c }); }).join('') + '</div>';
      }).join('') + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input type="text" class="sv-own" maxlength="30" aria-label="목록에 없는 반찬" placeholder="목록에 없는 반찬 적기" style="flex:1;min-width:150px;padding:8px;font:inherit;font-size:.92rem"><select class="sv-cat" aria-label="반찬 종류" style="padding:8px;font:inherit;font-size:.88rem"><option value="">종류</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select><button type="button" class="btn btn-line sv-own-add" style="' + BTN + '">더하기</button></div>' +
        '<input type="text" class="sv-memo" maxlength="100" aria-label="남길 말" placeholder="남길 말(선택) 예: 30인분" style="width:100%;box-sizing:border-box;margin-top:8px;padding:8px;font:inherit;font-size:.92rem">' +
        '<div style="margin-top:10px;font-size:.9rem"><span class="sv-sel">' + selText(sel) + '</span></div>' +
        '<button type="button" class="btn btn-solid sv-apply" style="' + BTN + 'margin-top:8px"' + (sel.length ? '' : ' disabled') + '>신청하기</button>';
      return html;
    }
    function selText(sel) { return sel.length ? '고른 것: <b>' + sel.map(function (p) { return esc(p.dish); }).join(', ') + '</b>' : '해 오실 반찬을 눌러 고르세요.'; }
    function toggle(box, day, dish, cat, force) {
      var sel = picks[day], i = -1; sel.forEach(function (p, k) { if (p.dish === dish) i = k; });
      if (i >= 0) { if (!force) sel.splice(i, 1); } else sel.push({ dish: dish, category: cat });
      Array.prototype.forEach.call(box.querySelectorAll('[data-pick]'), function (b) {
        if (b.dataset.pick !== dish || b.disabled) return;
        var on = sel.some(function (p) { return p.dish === dish; });
        b.setAttribute('aria-pressed', on); b.style.background = on ? '#111111' : '#fff'; b.style.color = on ? '#fff' : '#2B2A28'; b.style.borderColor = on ? '#111111' : '#D9D8D5';
      });
      box.querySelector('.sv-sel').innerHTML = selText(sel); box.querySelector('.sv-apply').disabled = !sel.length;
    }

    function each(sel, fn) { Array.prototype.forEach.call(el.querySelectorAll(sel), fn); }
    function draw() {
      if (!duty && !meal) { el.innerHTML = ''; return; }
      el.innerHTML = '<div class="form-card" style="margin-bottom:22px;padding:16px 18px;"><h3 style="margin:0 0 10px;font-size:1rem;color:var(--accent,#111111);">나의 봉사</h3>' +
        '<p id="svMsg" role="status" style="margin:0 0 6px;font-size:.88rem"></p>' + (duty ? dutyHTML() : '') + (meal ? mealHTML() : '') + '</div>';
      each('[data-year]', function (b) { b.onclick = function () { year = b.dataset.year; draw(); }; });
      each('[data-swap]', function (b) { b.onclick = function () { swapForm(b); }; });
      each('[data-ex]', function (b) {
        b.onclick = function () {
          var a = b.dataset.ex;
          if (a === 'accept' && !confirm('수락하면 두 분의 봉사가 바로 바뀝니다. 수락할까요?')) return;
          act(b, function () { return rpc('worship_exchange', { p_action: a, p_input: { id: b.dataset.id } }); },
            function (v) { return { accept: '교체되었습니다. 명단과 주보에 반영됩니다', decline: '거절했습니다', cancel: '요청을 취소했습니다', invalid: '그 사이 명단이 바뀌어 교체할 수 없습니다' }[v] || ''; });
        };
      });
      each('[data-cancel]', function (b) { b.onclick = function () { if (confirm('이 신청을 취소할까요?')) act(b, function () { return rpc('fellowship_apply', { p_action: 'cancel', p_input: { id: b.dataset.cancel } }); }, '신청을 취소했습니다'); }; });
      each('[data-close]', function (b) { b.onclick = function () { if (confirm(md(b.dataset.close) + ' 식탁교제를 목록에서 내릴까요? 신청 기록은 남습니다.')) act(b, function () { return rpc('fellowship_apply', { p_action: 'day_close', p_input: { day: b.dataset.close } }); }, '날짜를 내렸습니다'); }; });
      var add = el.querySelector('#svDayAdd');
      if (add) add.onclick = function () {
        var v = el.querySelector('#svDay').value;
        if (!v || at(v).getDay() !== 0) { say('주일 날짜를 골라 주세요', true); return; }
        openDay = v;
        act(add, function () { return rpc('fellowship_apply', { p_action: 'day_add', p_input: { day: v, note: el.querySelector('#svNote').value } }); }, md(v) + ' 식탁교제를 넣었습니다');
      };
      each('.sv-day', function (box) {
        var day = box.dataset.day; if (!box.querySelector('.sv-apply')) return;
        each2(box, '[data-pick]', function (b) { b.onclick = function () { toggle(box, day, b.dataset.pick, b.dataset.cat); }; });
        var own = box.querySelector('.sv-own');
        function addOwn() { var v = own.value.trim().replace(/\s+/g, ' '); if (!v) { own.focus(); return; } toggle(box, day, v, box.querySelector('.sv-cat').value, true); own.value = ''; }
        box.querySelector('.sv-own-add').onclick = addOwn;
        own.onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addOwn(); } };
        box.querySelector('.sv-apply').onclick = function () {
          openDay = day;
          act(this, function () { return rpc('fellowship_apply', { p_action: 'signup', p_input: { day: day, dishes: picks[day], memo: box.querySelector('.sv-memo').value } }).then(function (v) { picks[day] = []; return v; }); }, md(day) + ' 식탁교제에 신청했습니다. 감사합니다');
        };
      });
    }
    function each2(box, sel, fn) { Array.prototype.forEach.call(box.querySelectorAll(sel), fn); }
    refresh();
  }
  window.MyService = { load: load };
})();
